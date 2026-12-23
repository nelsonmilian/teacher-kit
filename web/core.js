// Exact fractions, numbers with a root or π in them, polynomials, how answers are shown, and the answer checks.
// It runs in the page (as window.KitCore) and under Node (require). It has no dependencies.
(function (root, factory) {
  function loadPackRules() {
    if (root.KitPackRules) { return root.KitPackRules; }
    if (typeof require === "function") {
      var fs = require("node:fs"), path = require("node:path");
      var candidates = [
        path.join(__dirname, "..", "pack_rules.json"),
        path.join(__dirname, "..", "src", "pack_rules.json")
      ];
      for (var i = 0; i < candidates.length; i++) {
        if (fs.existsSync(candidates[i])) { return JSON.parse(fs.readFileSync(candidates[i], "utf8")); }
      }
    }
    throw new Error("KitPackRules is not loaded (expected pack_rules.json).");
  }
  var api = factory(loadPackRules(), root);
  if (typeof module === "object" && module.exports) { module.exports = api; }
  root.KitCore = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function (PackRules, root) {
  "use strict";

  var LEVELS = PackRules.levels.slice();
  var SHOW_AS = PackRules.show_as.slice();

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
  function wider(o) { return o instanceof Surd || o instanceof Exact || o instanceof Poly || o instanceof Rational; }
  function widened(self, o) {
    return o instanceof Surd ? new Surd(self, F(0), o.unit) : o instanceof Exact ? wideOf(self) : polyOf(self);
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
    if (o instanceof Surd || o instanceof Exact) { return -o.cmp(this); }
    o = f(o);
    var l = this.n * o.d, r = o.n * this.d;
    return l < r ? -1 : l > r ? 1 : 0;
  };
  F.prototype.eq = function (o) { return this.cmp(o) === 0; };
  F.prototype.lt = function (o) { return this.cmp(o) < 0; };
  F.prototype.gt = function (o) { return this.cmp(o) > 0; };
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
  function lettered_(o) { return o instanceof Poly || o instanceof Rational; }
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
    if (x.n < 0n) { throw new Error("The square root of " + x + " is not a real number."); }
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
    if (apart(this, o)) { return wideOf(this).add(o); }
    o = parts(o);
    return surd(this.a.add(o.a), this.b.add(o.b), sharedUnit(this, o));
  };
  Surd.prototype.sub = function (o) {
    if (lettered_(o)) { return polyOf(this).sub(o); }
    if (apart(this, o)) { return wideOf(this).sub(o); }
    o = parts(o);
    return surd(this.a.sub(o.a), this.b.sub(o.b), sharedUnit(this, o));
  };
  Surd.prototype.neg = function () { return new Surd(this.a.neg(), this.b.neg(), this.unit); };
  Surd.prototype.mul = function (o) {
    if (lettered_(o)) { return polyOf(this).mul(o); }
    // Two different roots multiply into one, √2 × √3 = √6, and π times π is π²: the wider kind works both out.
    if (apart(this, o) || (o instanceof Surd && o.unit === "pi" && this.unit === "pi")) { return wideOf(this).mul(o); }
    o = parts(o);
    var unit = sharedUnit(this, o), both = this.b.mul(o.b);
    var squared = both.n === 0n ? F(0) : both.mul(F(unit));
    return surd(this.a.mul(o.a).add(squared), this.a.mul(o.b).add(this.b.mul(o.a)), unit);
  };
  Surd.prototype.div = function (o) {
    if (lettered_(o)) { return polyOf(this).div(o); }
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
    o = wideOf(o);
    return made(sumPlus(sumTimes(this.above, o.below), sumTimes(o.above, this.below)), sumTimes(this.below, o.below));
  };
  Exact.prototype.neg = function () { return new Exact(sumScaled(this.above, F(-1)), this.below); };
  Exact.prototype.sub = function (o) { return lettered_(o) ? polyOf(this).sub(o) : this.add(wideOf(o).neg()); };
  Exact.prototype.mul = function (o) {
    if (lettered_(o)) { return polyOf(this).mul(o); }
    o = wideOf(o);
    return made(sumTimes(this.above, o.above), sumTimes(this.below, o.below));
  };
  Exact.prototype.div = function (o) {
    if (lettered_(o)) { return polyOf(this).div(o); }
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

  function isZero(x) { return x instanceof F && x.n === 0n; }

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
    if (typeof values !== "object" || values === null || isNumber(values) || lettered_(values)) {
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
    if (typeof values !== "object" || values === null || isNumber(values) || lettered_(values)) {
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
  Rational.prototype.tex = function () { return "\\frac{" + this.above.tex() + "}{" + this.below.tex() + "}"; };
  if (typeof Symbol !== "undefined" && Symbol.toPrimitive) { Rational.prototype[Symbol.toPrimitive] = lettersOnly; }

  /* ---------- what is done with a polynomial: its parts, dividing, repeated roots, turning points, limits ---------- */

  // Whether an exact value is zero.
  function nothing(value) { return value instanceof F ? value.n === 0n : value.eq(F(0)); }

  // --- its parts ---

  // P(4, 0, -2, 7) has degree() 3, leading() 4, constant() 7, coef(1) -2 and termCount() 3, and its name() is
  // "cubic trinomial". With several letters, degree("x") is the highest power of x alone.
  var wholeDegree = Poly.prototype.degree;
  Poly.prototype.degree = function (letter) {
    if (letter === undefined) { return wholeDegree.call(this); }
    var name = letterName(letter);
    return termsOf(this).reduce(function (most, term) { return Math.max(most, term[1][name] || 0); }, 0);
  };
  Poly.prototype.constant = function () { return has(this.terms, "") ? this.terms[""][0] : F(0); };

  // Several answers at once. A check gives them as a list, [2, 3], and they are stated in that order: the key
  // prints what the pack states, so a list that matched in any order could print a wrong one. Where the order does
  // not count the list says so: the engine's own lists of solutions do (the roots of a polynomial), and a check
  // says it of any other with AnyOrder([2, 3]).
  function List(items, anyOrder) { this.items = items; this.anyOrder = !!anyOrder; }
  List.prototype.tex = function () { return this.items.map(function (item) { return tex(item); }).join(", "); };
  List.prototype.toString = function () { return this.items.map(String).join(", "); };

  // Whether a value is written as math: it has a letter, a root or π in it.
  function isMath(value) {
    return value instanceof Surd || value instanceof Exact || value instanceof Poly || (value instanceof Answer && value.math) ||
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
  function constantOf(node) {
    var a, b;
    switch (node.t) {
      case "num": return node.v;
      case "pi": return PI;
      case "sqrt": return rootOf(constantOf(node.a), node.n);
      case "neg": return constantOf(node.a).neg();
      case "+": return constantOf(node.a).add(constantOf(node.b));
      case "-": return constantOf(node.a).sub(constantOf(node.b));
      case "*": return constantOf(node.a).mul(constantOf(node.b));
      case "/": return constantOf(node.a).div(constantOf(node.b));
      case "^":
        a = constantOf(node.a);
        b = constantOf(node.b);
        if (!(b instanceof F)) { throw new Error("a power that is not a fraction"); }
        return a.pow(b);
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
  // A number where one is needed, exactly: a fraction, or a number with roots or π in it.
  function exactOf(value, what) {
    if (isNumber(value)) { return value; }
    if (typeof value === "string") {
      var read = readExact(value);
      if (read === null) { throw new Error(what + ' takes a number, and "' + value + '" is not one.'); }
      return read;
    }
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
  ["x", "y", "z"].forEach(function (name, at) {
    Object.defineProperty(Tuple.prototype, name, { get: function () { return this.items[at]; } });
  });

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
    this.names = this.gap.letters().filter(function (name) { return !LETTER.test(name); });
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
    if (x instanceof Rational) { return { n: x.above, d: x.below, tex: x.tex() }; }
    if (x instanceof Poly) { poly = x; } else if (typeof x === "string" && (CALLED.test(x.trim()) || MARKED.test(nameMarks(x).replace(/\s+/g, "")))) { poly = lettered(nameMarks(x).replace(/\s+/g, "")); } else if (typeof x === "string" && LETTER.test(x.trim())) { poly = P(x); } else { poly = polyOf(exactOf(x, "Equation")); }
    return { n: poly, d: polyOf(1), tex: poly.tex(), poly: poly };
  }
  // An equation's numbers are written as decimals with tex("decimal"), as a line of best fit is: y = 5.31x + 56.73.
  Equation.prototype.tex = function (form) {
    function side(one) { return form === "decimal" && one.poly ? one.poly.tex("decimal") : one.tex; }
    return side(this.left) + " = " + side(this.right);
  };

  // --- numbers left as they are written ---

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

  // --- amounts in units ---

  // A name without its accents or a full stop after it, in small letters: "Días" and "ft." are dias and ft.
  function bare(name) { return String(name).trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\.$/, "").replace(/\s+/g, " "); }

  // --- logic parsing and truth evaluation (used by Venn diagrams, circuits, plainMath and drawnChecks) ---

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

  /* ---------- standard methods a check can call ---------- */

  // A whole number as a plain one where plain arithmetic keeps it exact, so that a check can go on with + and *.
  function plainOr(value) { return value.d === 1n && value.n <= 9007199254740991n && value.n >= -9007199254740991n ? Number(value.n) : value; }
  // A number a check hands over, exactly: 0.25 written there is one quarter, and "2 1/2" is five halves.
  function taken(x, doing) { return typeof x === "number" ? written(x) : fractionOf(x, doing); }

  // --- whole parts, rounding up and down, and what is left over ---

  F.prototype.floor = function () { var whole = this.n / this.d; return F(this.n < 0n && this.n % this.d !== 0n ? whole - 1n : whole); };
  F.prototype.abs = function () { return this.n < 0n ? this.neg() : this; };
  F.prototype.tex = function (form) { return tex(this, form); };


  function lettersIn(node, found) {
    if (node.t === "sym") { found[node.v] = true; }
    if (node.a) { lettersIn(node.a, found); }
    if (node.b) { lettersIn(node.b, found); }
    return found;
  }

  // --- statistics ---

  // Data([9, 72, 105, 64, 8]) is a set of numbers. Its measures are exact: .mean(), .median(), .mode(), .range(),
  function added(values) { return values.reduce(function (a, b) { return a.add(b); }, F(0)); }

  /* ---------- scientific notation ---------- */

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
  Plan.prototype.start = function (name) { return this.job(name).start; };
  Plan.prototype.finish = function (name) { var job = this.job(name); return job.start.add(job.time); };
  Plan.prototype.slack = function (name) { var job = this.job(name); return job.late.sub(job.start); };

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
  Pairs.prototype.inputs = function () { return onceEach(this.list.map(function (one) { return one[0]; })); };
  Pairs.prototype.outputs = function (input) {
    if (input === undefined) { return onceEach(this.list.map(function (one) { return one[1]; })); }
    return onceEach(this.list.filter(function (one) { return sameItem(one[0], String(input).trim()); }).map(function (one) { return one[1]; }));
  };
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
  function parseAnswer(text) {
    var read = readNumber(text);
    return read ? read.value : String(text).trim();
  }
  // The form the key prints a problem's answer in: what its show_as says, or else the form the pack states it in.
  // So 0.75 stays a decimal, 1 3/4 a mixed number, 40% a percent and $3.50 money, and 8\frac{2}{3} a mixed number.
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

  /* ---------- facts a problem takes as known ---------- */

  // How many sides a shape has, the faces of a solid and what a coin is worth are not written in a problem. A check
  // looks them up here, so the kit checks them like the rest: sides("hexagon") is 6, solid("cube").faces is 6 and
  // coin("dime") is 10. A length or a time is turned into another by Amount: Amount(1, "week").to("days") is 7.
  var POLYGONS = [null, null, null, ["triangle", "triángulo"], ["quadrilateral", "cuadrilátero"], ["pentagon", "pentágono"], ["hexagon", "hexágono"],
    ["heptagon", "heptágono"], ["octagon", "octágono"], ["nonagon", "eneágono"], ["decagon", "decágono"], ["hendecagon", "endecágono"],
    ["dodecagon", "dodecágono"]];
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
      case "structured":
        if (inner && (inner.form === "sequence" || inner.form === "set") && Array.isArray(inner.items)) {
          items = inner.items.map(fromEngine);
          if (items.some(function (item) { return item === undefined; })) { return undefined; }
          return new List(items, inner.ordered === false || inner.form === "set");
        }
        return undefined;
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
    var answered = result ? fromEngine(result.worked) : undefined;
    if (answered === undefined && typeof problem.answer === "string") { answered = problem.answer; }
    // Rust checks exact endpoints, unions and direction. Bind its verdict to the rows actually drawn.
    // A bare assignment has no drawing yet. Its generated key is checked when expanded.
    var pending = problem.math && !problem.check && !problem.figure && !problem.key_figure;
    var checked = result && result.number_line;
    function shade(figure) { return figure && has(figure, "line") && has(figure, "shade") ? figure.shade : null; }
    if (!pending && result && result.ok && result.worked && ["region", "interval", "comparison"].indexOf(result.worked.kind) >= 0) {
      if (JSON.stringify(shade(problem.figure)) !== JSON.stringify(checked ? checked.sheet : null) ||
          JSON.stringify(shade(problem.key_figure)) !== JSON.stringify(checked ? checked.key : null)) {
        notes.push("The number-line shading changed after checking. Check the current drawing again.");
      }
    }
    var checkedBox = result && result.box_plot;
    function boxSnapshot(figure) {
      if (!figure || typeof figure !== "object" || !has(figure, "box_plot")) { return null; }
      return figure.outliers !== undefined ? { box_plot: figure.box_plot, outliers: figure.outliers } : { box_plot: figure.box_plot };
    }
    if (!pending && result && result.ok && checkedBox) {
      if (JSON.stringify(boxSnapshot(problem.figure)) !== JSON.stringify(checkedBox.sheet) ||
          JSON.stringify(boxSnapshot(problem.key_figure)) !== JSON.stringify(checkedBox.key)) {
        notes.push("The box plot changed after checking. Check the current drawing again.");
      }
    }
    if (!problem.key_figure || typeof problem.key_figure !== "object") {
      // R4: a prompt-only plane figure with a shaded region is checked against the inequality answer.
      if (!problem.open && problem.check && typeof problem.answer === "string" && /[<>≤≥]/.test(plainMarks(problem.answer)) &&
          problem.figure && typeof problem.figure === "object" && has(problem.figure, "plane") &&
          !mentions([problem.check, problem.cross_check].filter(Boolean), "figure")) {
        var sheetRegions = (Array.isArray(problem.figure.shade) ? problem.figure.shade : [])
          .filter(function (region) { return region && typeof region === "object" && Array.isArray(region.where); });
        if (sheetRegions.length === 1) {
          try {
            var sheetEnds = problem.figure.plane.map(function (span) { return [plotNumber(span[0]).at, plotNumber(span[1]).at]; });
            checkShadedRegion(sheetRegions[0], problem.answer, problem.figure.plane, sheetEnds, true, { notes: notes, doubts: doubts, seen: null });
          } catch (error) { /* plane bounds could not be read here */ }
        }
      }
      return { notes: notes, doubts: doubts };
    }
    var kept = keptOfResult(result);
    if (problem.open) {
      var typedOpen = typedOnKey(problem, [], kept);
      if (typedOpen) { doubts.push(typedOpen.split(". ")[0] + ". The problem does not state it, and nothing worked it out. " + OPEN_TIES); }
      keyGraphDoubts(problem, problem.key_figure, kept).forEach(function (doubt) { doubts.push(doubt); });
      return { notes: notes, doubts: doubts };
    }
    var keyed = keyTies(problem, answered, kept), rest = problem;
    if (checked && checked.key) { keyed.seen = without(keyed.seen, "shade"); }
    numberLineTies(problem, answered, kept, keyed);
    shadedTies(problem, answered, keyed);
    dataPictureTies(problem, answered, kept, keyed);
    piecewiseTies(problem, result, keyed);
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
      doubts = doubts.concat(held.doubts);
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


  // A value judged as an answer is: an exact number, text, math, or a list of them, and nothing else.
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
    if (value instanceof Surd || value instanceof Exact || value instanceof List || value instanceof Answer) { return { value: value }; }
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


  // A picture without one of its settings, or without one thing of a list it holds.
  function without(figure, name, item) {
    var out = {};
    Object.keys(figure || {}).forEach(function (key) { out[key] = figure[key]; });
    if (item === undefined) { delete out[name]; } else if (Array.isArray(out[name])) { out[name] = out[name].filter(function (one) { return JSON.stringify(one) !== JSON.stringify(item); }); }
    return out;
  }
  // Clear a checked display array while keeping the key present so SCALES still treats scale/step/top/from as layout.
  function clearField(figure, name) {
    var out = {};
    Object.keys(figure || {}).forEach(function (key) { out[key] = figure[key]; });
    if (Array.isArray(out[name])) { out[name] = []; }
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
    var items = Array.isArray(answered) ? answered : answered instanceof List ? answered.items : null;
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
  function pointLabel(point) {
    if (!Array.isArray(point)) { return ""; }
    for (var i = 2; i < point.length; i++) {
      var item = point[i];
      if (typeof item === "string") {
        var trimmed = item.trim();
        if (trimmed && trimmed !== "open" && trimmed !== "closed" && trimmed.indexOf("{}") < 0) {
          return trimmed;
        }
      }
    }
    return "";
  }
  function samePoint(a, b) {
    try { return compared(a[0], b[0]) === 0 && compared(a[1], b[1]) === 0; } catch (error) { return false; }
  }
  function parsePointText(text) {
    var m = /^\((.*)\)$/.exec(String(text || "").trim());
    if (!m) { return null; }
    var parts = splitTop(m[1], false);
    if (!parts || parts.length !== 2) { return null; }
    var x = readValue(parts[0]), y = readValue(parts[1]);
    return x instanceof F && y instanceof F ? [x, y] : null;
  }
  function keptPoints(kept) {
    var out = [];
    Object.keys(kept || {}).forEach(function (name) {
      var entry = kept[name];
      if (!entry || typeof entry.text !== "string") { return; }
      var one = parsePointText(entry.text);
      if (one) { out.push(one); return; }
      var list = splitTop(entry.text.trim(), false);
      if (Array.isArray(list)) {
        list.forEach(function (part) {
          var item = parsePointText(part);
          if (item) { out.push(item); }
        });
      }
    });
    return out;
  }
  function sheetEndpoints(sheet) {
    var out = [];
    ["segments", "lines", "rays"].forEach(function (kind) {
      (Array.isArray(sheet && sheet[kind]) ? sheet[kind] : []).forEach(function (item) {
        var ends = Array.isArray(item) ? lineThrough(item) : null;
        if (ends) { out.push(ends.from, ends.to); }
      });
    });
    return out;
  }
  function isHelperPoint(point, x, y, sheet, keptList, allowSheetVertex) {
    if (keptList.some(function (p) { return samePoint([x, y], p); })) { return true; }
    var hasLabel = !!pointLabel(point);
    if (x.eq(0) && y.eq(0) && hasLabel) { return true; }
    if (allowSheetVertex && hasLabel && sheetEndpoints(sheet).some(function (p) { return samePoint([x, y], p); })) { return true; }
    return false;
  }
  function pointOnAnyLine(x, y, lines) {
    return (Array.isArray(lines) ? lines : []).some(function (line) {
      var ends = Array.isArray(line) ? lineThrough(line) : null;
      if (!ends) { return false; }
      try {
        return ends.to[0].sub(ends.from[0]).mul(y.sub(ends.from[1])).sub(ends.to[1].sub(ends.from[1]).mul(x.sub(ends.from[0]))).eq(0);
      } catch (error) { return false; }
    });
  }
  function isZeroValue(value) {
    return value instanceof F ? value.eq(0) : value instanceof Poly ? !termsOf(value).length : false;
  }
  function polyOfExpression(expr) {
    try {
      var ratio = ratioOf(readMath(expr)), value = quotientOf(ratio.n, ratio.d);
      if (value instanceof F) { return polyOf(value); }
      if (value instanceof Rational && !value.below.letters().length && plainNumbers(value.below) && !value.below.constant().eq(0)) {
        value = value.above.div(value.below.constant());
      }
      return value instanceof Poly && value.letters().every(function (name) { return name === "x"; }) && plainNumbers(value) ? value : null;
    } catch (error) { return null; }
  }
  function equationOfText(text) {
    if (typeof text !== "string") { return null; }
    var raw = plainMarks(plotText(text)).trim();
    if (!raw) { return null; }
    var plot = plotStated(text), gap = null;
    if (/^[^=<>≤≥]+=[^=<>≤≥]+$/.test(raw)) {
      try {
        var halves = raw.split("=");
        var eq = new Equation(new Expr(readMath(halves[0])), new Expr(readMath(halves[1])));
        if (!eq.names.length && eq.gap.letters().every(function (name) { return name === "x" || name === "y"; })) {
          gap = eq.gap;
        }
      } catch (error) { /* not an exact polynomial equation */ }
    }
    if (!gap && PLOT_LEAD.x.test(raw)) {
      var poly = polyOfExpression(raw.replace(PLOT_LEAD.x, ""));
      if (poly) { gap = P("y").sub(poly); }
    }
    if (!gap && !plot) { return null; }
    return { gap: gap, plot: plot, said: text.trim() };
  }
  function supportedGraphsFor(problem, kept) {
    var specs = [], values = { given: problem.given, kept: kept || {} };
    ["text", "solution", "key_steps", "look_for"].forEach(function (field) {
      var said = problem[field];
      if (!said || typeof said !== "object") { return; }
      var words = {};
      Object.keys(said).forEach(function (language) {
        words[language] = [].concat(said[language]).map(function (line) {
          try { return fill(String(line), { given: givenIn(problem.given, language), kept: values.kept }); } catch (error) { return String(line); }
        });
        words[language].forEach(function (line) {
          line.replace(/\\\((.*?)\\\)/g, function (all, inner) {
            if (inner.indexOf("=") >= 0) {
              var eq = equationOfText(inner);
              if (eq) { specs.push(eq); }
            }
            return all;
          });
        });
      });
      printedIn({ text: words }).graphs.forEach(function (g) {
        specs.push({ gap: g.poly ? P("y").sub(g.poly) : g.gap || null, plot: g.plot || plotStated(g.written), said: g.written });
      });
    });
    Object.keys(values.kept).forEach(function (name) {
      var entry = values.kept[name];
      if (entry && typeof entry.text === "string" && entry.text.indexOf("=") >= 0) {
        var eq = equationOfText(entry.text);
        if (eq) { specs.push(eq); }
      }
    });
    Object.keys(problem.given || {}).forEach(function (name) {
      var value = problem.given[name];
      if (typeof value === "string") {
        var eq = value.indexOf("=") >= 0 ? equationOfText(value) : null;
        if (!eq && /\bx\b/.test(value)) { eq = equationOfText(value); }
        if (eq) { specs.push(eq); }
      }
    });
    return specs;
  }
  // Exact polynomial equation proportionality: gapA = c * gapB for a nonzero rational c.
  function samePolyEquation(gapA, gapB) {
    if (!gapA || !gapB) { return false; }
    try {
      var ta = Object.keys(gapA.terms || {}).filter(function (k) { return !gapA.terms[k][0].eq(0); });
      var tb = Object.keys(gapB.terms || {}).filter(function (k) { return !gapB.terms[k][0].eq(0); });
      if (!ta.length || ta.length !== tb.length) { return false; }
      var ratio = null;
      for (var i = 0; i < ta.length; i++) {
        var key = ta[i];
        if (!has(gapB.terms, key) || gapB.terms[key][0].eq(0)) { return false; }
        var cur = gapA.terms[key][0].div(gapB.terms[key][0]);
        if (ratio === null) { ratio = cur; if (ratio.eq(0)) { return false; } }
        else if (!cur.eq(ratio)) { return false; }
      }
      return ratio !== null;
    } catch (error) { return false; }
  }
  // Canonical symbolic key for exact comparison of nonpolynomial plot expressions without sampling.
  function canonicalPlotNode(node) {
    if (!node) { return ""; }
    switch (node.t) {
      case "num": return "n:" + node.v.n.toString() + "/" + node.v.d.toString();
      case "pi": return "pi";
      case "sym": return "v:" + node.v;
      case "neg": {
        var inner = canonicalPlotNode(node.a);
        return node.a && node.a.t === "neg" ? canonicalPlotNode(node.a.a) : "(-" + inner + ")";
      }
      case "abs": return "abs(" + canonicalPlotNode(node.a) + ")";
      case "sqrt": {
        var n = node.n || 2;
        if (n === 2 && node.a && node.a.t === "^" && node.a.b && node.a.b.t === "num" && node.a.b.v.eq(2)) {
          return "abs(" + canonicalPlotNode(node.a.a) + ")";
        }
        return "rt[" + n + "](" + canonicalPlotNode(node.a) + ")";
      }
      case "+": {
        var addTerms = [];
        (function flat(x) { if (x && x.t === "+") { flat(x.a); flat(x.b); } else { addTerms.push(canonicalPlotNode(x)); } })(node);
        return "+(" + addTerms.sort().join(",") + ")";
      }
      case "-": {
        var subTerms = [canonicalPlotNode(node.a), "(-" + canonicalPlotNode(node.b) + ")"];
        if (node.b && node.b.t === "neg") { subTerms[1] = canonicalPlotNode(node.b.a); }
        return "+(" + subTerms.sort().join(",") + ")";
      }
      case "*": {
        var mulTerms = [];
        (function flat(x) { if (x && x.t === "*") { flat(x.a); flat(x.b); } else { mulTerms.push(canonicalPlotNode(x)); } })(node);
        return "*(" + mulTerms.sort().join(",") + ")";
      }
      case "/": if (node.a && node.b && node.a.t === "fn" && node.b.t === "fn" && node.a.f === "ln" && node.b.f === "ln" && node.b.a.t === "num") { return "log[" + canonicalPlotNode(node.b.a) + "](" + canonicalPlotNode(node.a.a) + ")"; }
        return "/(" + canonicalPlotNode(node.a) + "," + canonicalPlotNode(node.b) + ")";
      case "^": {
        if (node.a && node.a.t === "sym" && node.a.v === "e") { return "exp(" + canonicalPlotNode(node.b) + ")"; }
        return "^(" + canonicalPlotNode(node.a) + "," + canonicalPlotNode(node.b) + ")";
      }
      case "fn": {
        if (node.f === "log") {
          var baseKey = node.base ? canonicalPlotNode(node.base) : "n:10/1";
          return "log[" + baseKey + "](" + canonicalPlotNode(node.a) + ")";
        }
        return node.f + "(" + canonicalPlotNode(node.a) + ")";
      }
      default: return "";
    }
  }
  function samePlotTree(exprA, exprB) {
    if (typeof exprA !== "string" || typeof exprB !== "string") { return false; }
    try {
      var a = plainMarks(plotText(exprA)).replace(PLOT_LEAD.x, "").trim();
      var b = plainMarks(plotText(exprB)).replace(PLOT_LEAD.x, "").trim();
      if (!a || !b) { return false; }
      var ka = canonicalPlotNode(readMath(a)), kb = canonicalPlotNode(readMath(b));
      return !!ka && ka === kb;
    } catch (error) { return false; }
  }
  function curveSpan(raw, ends, values) {
    var low = ends ? ends[0][0] : -5, high = ends ? ends[0][1] : 5;
    if (raw.from !== undefined) {
      try { low = Math.max(low, plotNumber(typeof raw.from === "string" ? fill(raw.from, values) : raw.from).at); } catch (error) { return null; }
    }
    if (raw.to !== undefined) {
      try { high = Math.min(high, plotNumber(typeof raw.to === "string" ? fill(raw.to, values) : raw.to).at); } catch (error) { return null; }
    }
    return high > low ? [low, high] : null;
  }
  function expandExpr(rawExpr, values, stated) {
    var expr = String(rawExpr);
    if (typeof stated === "string") { expr = expr.split("{}").join(stated); }
    try { expr = fill(expr, values); } catch (error) { return null; }
    return expr.indexOf("{") >= 0 ? null : expr;
  }
  function checkGraphItem(item, target, ends, values, stated) {
    var showCurve = " The key's picture has to show the answer: write \"{}\" for the expression and the key draws the answer itself.";
    if (item.kind === "line") {
      var lineEnds = lineThrough(item.raw);
      if (!lineEnds) { return { status: "unreadable", label: "a line" }; }
      var from = lineEnds.from, to = lineEnds.to;
      var lineLabel = from[0].eq(to[0]) ? "x = " + show(from[0]) : (function () {
        var slope = to[1].sub(from[1]).div(to[0].sub(from[0]));
        return "y = " + plainMath(polyOf(P("x").mul(slope).add(from[1].sub(slope.mul(from[0])))).tex());
      })();
      if (from[0].eq(to[0]) && from[1].eq(to[1])) {
        return { status: "mismatch", label: lineLabel, note: "key_figure draws a line through " + onPlane(from[0], from[1]) + " and " + onPlane(to[0], to[1]) + ", which does not define a line. The key's picture has to show the answer." };
      }
      if (target.gap) {
        var dxExact = to[0].sub(from[0]), dyExact = to[1].sub(from[1]);
        var xt = P("t").mul(dxExact).add(from[0]), yt = P("t").mul(dyExact).add(from[1]);
        var lineSub = null;
        try { lineSub = target.gap.at({ x: xt, y: yt }); } catch (error) { lineSub = null; }
        if (isZeroValue(lineSub)) { return { status: "match", label: lineLabel }; }
        var mid = [from[0].add(to[0]).div(2), from[1].add(to[1]).div(2)];
        var quarter = [from[0].mul(3).add(to[0]).div(4), from[1].mul(3).add(to[1]).div(4)];
        var failAt = !liesOn(target.gap, from[0], from[1]) ? from : !liesOn(target.gap, to[0], to[1]) ? to :
          !liesOn(target.gap, mid[0], mid[1]) ? mid : !liesOn(target.gap, quarter[0], quarter[1]) ? quarter : null;
        var whereLine = failAt ? "which does not pass through " + onPlane(failAt[0], failAt[1]) : "which does not lie along that line";
        return { status: "mismatch", label: lineLabel,
          note: "key_figure draws a line through " + onPlane(from[0], from[1]) + " and " + onPlane(to[0], to[1]) + ", and the answer is " + plainMath(target.said) +
            ", " + whereLine + ". The key's picture has to show the answer." };
      }
      if (!target.plot || !ends) { return { status: "unreadable", label: lineLabel }; }
      var x1 = approx(from[0]), y1 = approx(from[1]), x2 = approx(to[0]), y2 = approx(to[1]);
      var dx = x2 - x1, dy = y2 - y1, offLine = null, checkedLine = false;
      for (var li = 0; li < 48 && !offLine; li++) {
        var t = (li + 0.4142) / 48, lx = x1 + dx * t, ly = y1 + dy * t;
        if (lx < ends[0][0] || lx > ends[0][1] || ly < ends[1][0] || ly > ends[1][1]) { continue; }
        checkedLine = true;
        var gLine = target.plot.gap(lx, ly), sLine = Math.abs(target.plot.gap(lx, ly + 1)) + Math.abs(target.plot.gap(lx, ly - 1)) + 1;
        if (!(Math.abs(gLine) <= 1e-6 * sLine)) { offLine = [lx, ly]; }
      }
      if (!checkedLine && !offLine) { return { status: "unreadable", label: lineLabel }; }
      if (!offLine) { return { status: "unverified", label: lineLabel,
        doubt: "key_figure draws the line " + lineLabel + ", and the kit cannot verify symbolically that it matches " + plainMath(target.said) + ". Check it by hand." }; }
      return { status: "mismatch", label: lineLabel,
        note: "key_figure draws a line through " + onPlane(from[0], from[1]) + " and " + onPlane(to[0], to[1]) + ", and the answer is " + target.said +
          ": the two differ near (" + Math.round(offLine[0] * 100) / 100 + ", " + Math.round(offLine[1] * 100) / 100 + "). The key's picture has to show the answer." };
    }
    if (item.kind === "poly") {
      var curve = drawnCurve(item.raw.poly);
      if (!curve) { return { status: "unreadable", label: "a curve" }; }
      var polyLabel = "y = " + plainMath(curve.tex());
      if (target.gap) {
        var zero = null;
        try { zero = target.gap.at({ y: curve }); } catch (error) { zero = null; }
        if (isZeroValue(zero)) { return { status: "match", label: polyLabel }; }
        return { status: "mismatch", label: polyLabel,
          note: "key_figure draws the curve y = " + plainMath(curve.tex()) + ", and the answer is " + plainMath(target.said) + ". The key's picture has to show the answer." };
      }
      if (!target.plot || !ends) { return { status: "unreadable", label: polyLabel }; }
      var polySpan = curveSpan(item.raw, ends, values);
      if (!polySpan) { return { status: "unreadable", label: polyLabel }; }
      var offPoly = null, checkedPoly = false;
      for (var pi = 0; pi < 48 && !offPoly; pi++) {
        var px = polySpan[0] + (polySpan[1] - polySpan[0]) * (pi + 0.4142) / 48, py;
        try { py = approx(curve.at({ x: px })); } catch (error) { continue; }
        if (!isFinite(py)) { continue; }
        checkedPoly = true;
        var gPoly = target.plot.gap(px, py), sPoly = Math.abs(target.plot.gap(px, py + 1)) + Math.abs(target.plot.gap(px, py - 1)) + 1;
        if (!(Math.abs(gPoly) <= 1e-6 * sPoly)) { offPoly = [px, py]; }
      }
      if (!checkedPoly && !offPoly) { return { status: "unreadable", label: polyLabel }; }
      if (!offPoly) { return { status: "unverified", label: polyLabel,
        doubt: "key_figure draws the curve " + polyLabel + ", and the kit cannot verify symbolically that it matches " + plainMath(target.said) + ". Check it by hand." }; }
      return { status: "mismatch", label: polyLabel,
        note: "key_figure draws the curve " + polyLabel + ", and the answer is " + target.said + ". The key's picture has to show the answer." };
    }
    if (item.kind === "fn") {
      var fnLabel = "y = " + String(item.raw.fn).replace(PLOT_LEAD.x, "").trim();
      var fnExpr = expandExpr(item.raw.fn, values, stated);
      if (fnExpr === null) { return { status: "unreadable", label: fnLabel }; }
      var fnSpan = curveSpan(item.raw, ends, values);
      if (!fnSpan) { return { status: "unreadable", label: fnLabel }; }
      var f;
      try { f = plotOf(fnExpr, ["x"], PLOT_LEAD.x); } catch (error) { return { status: "unreadable", label: fnLabel }; }
      var exactOff = false;
      if (target.gap) {
        var fnPoly = polyOfExpression(plainMarks(plotText(fnExpr)).replace(PLOT_LEAD.x, ""));
        if (fnPoly) {
          var fnZero = null;
          try { fnZero = target.gap.at({ y: fnPoly }); } catch (error) { fnZero = null; }
          if (isZeroValue(fnZero)) { return { status: "match", label: fnLabel }; }
          exactOff = true;
        }
      }
      // Recognize exact even-y polynomial relations against ±sqrt(p(x)) branches (e.g. semicircles).
      if (!exactOff && target.gap) {
        try {
          var fnTree = readMath(plainMarks(plotText(fnExpr)).replace(PLOT_LEAD.x, ""));
          var radInner = fnTree && fnTree.t === "sqrt" && (!fnTree.n || fnTree.n === 2) ? fnTree.a :
            (fnTree && fnTree.t === "neg" && fnTree.a && fnTree.a.t === "sqrt" && (!fnTree.a.n || fnTree.a.n === 2) ? fnTree.a.a : null);
          if (radInner) {
            var radRatio = ratioOf(radInner), radPoly = quotientOf(radRatio.n, radRatio.d);
            if (radPoly instanceof Poly && radPoly.letters().every(function (nm) { return nm === "x"; }) && plainNumbers(radPoly)) {
              var gapKeys = Object.keys(target.gap.terms || {});
              var allEvenY = gapKeys.length > 0 && gapKeys.every(function (k) { return ((target.gap.terms[k][1].y || 0) % 2) === 0; });
              if (allEvenY) {
                var subPoly = polyOf(0);
                gapKeys.forEach(function (k) {
                  var entry = target.gap.terms[k], coef = entry[0], exps = entry[1];
                  var xPow = exps.x ? P("x").pow(exps.x) : polyOf(1);
                  var yPow = exps.y ? radPoly.pow(exps.y / 2) : polyOf(1);
                  subPoly = subPoly.add(xPow.mul(yPow).mul(coef));
                });
                if (isZeroValue(subPoly)) { return { status: "match", label: fnLabel }; }
              }
            }
          }
        } catch (error) { /* fall through */ }
      }
      if (!exactOff && samePlotTree(fnExpr, target.said || stated)) {
        return { status: "match", label: fnLabel };
      }
      // Recognize exact piecewise linear |a*x + b| branches when fn has a restricted domain.
      if (!exactOff && (item.raw.from !== undefined || item.raw.to !== undefined)) {
        var absMatch = /^\s*(?:y|[A-Za-z]\s*\(\s*x\s*\))\s*=\s*\|\s*([^|]+)\s*\|\s*$/.exec(plainMarks(String(target.said || stated || ""))) ||
          /^\s*\|\s*([^|]+)\s*\|\s*$/.exec(plainMarks(String(target.said || stated || "")));
        if (absMatch) {
          var innerAbs = polyOfExpression(absMatch[1]);
          var branchPoly = polyOfExpression(plainMarks(plotText(fnExpr)).replace(PLOT_LEAD.x, ""));
          if (innerAbs && branchPoly && (branchPoly.eq(innerAbs) || branchPoly.eq(innerAbs.neg()))) {
            var loB = fValAt(branchPoly, fnSpan[0]), hiB = fValAt(branchPoly, fnSpan[1]);
            if (loB !== null && hiB !== null && loB >= -1e-9 && hiB >= -1e-9) { return { status: "match", label: fnLabel }; }
          }
        }
      }
      function fValAt(poly, xNum) {
        try { return approx(poly.at({ x: F(String(Math.round(xNum * 1e6) / 1e6)) })); } catch (error) { return null; }
      }
      var offFn = null, checkedFn = false;
      if (target.plot) {
        for (var k = 0; k < 48 && offFn === null; k++) {
          var x = fnSpan[0] + (fnSpan[1] - fnSpan[0]) * (k + 0.4142) / 48, y = f(x);
          if (!isFinite(y)) { if (target.plot.fn && isFinite(target.plot.fn(x))) { offFn = [x, target.plot.fn(x)]; checkedFn = true; } continue; }
          checkedFn = true;
          var gFn = target.plot.gap(x, y), sFn = Math.abs(target.plot.gap(x, y + 1)) + Math.abs(target.plot.gap(x, y - 1)) + 1;
          if (!(Math.abs(gFn) <= 1e-6 * sFn)) { offFn = [x, y]; }
        }
      }
      if (!exactOff) {
        if (!checkedFn && !offFn) { return { status: "unreadable", label: fnLabel }; }
        if (!offFn) { return { status: "unverified", label: fnLabel,
          doubt: "key_figure draws the curve " + fnLabel + ", and the kit cannot verify symbolically that it matches " + plainMath(target.said || stated || "") + ". Check it by hand." }; }
      }
      var whereFn = offFn ? "near (" + Math.round(offFn[0] * 100) / 100 + ", " + Math.round(offFn[1] * 100) / 100 + ")" : "from it";
      return { status: "mismatch", label: fnLabel,
        note: "key_figure draws the curve y = " + item.raw.fn + ", and the answer is " + stated + ": the two differ " + whereFn + "." + showCurve };
    }
    var relLabel = String(item.raw.relation).trim();
    var relExpr = expandExpr(item.raw.relation, values, stated);
    if (relExpr === null || !ends) { return { status: "unreadable", label: relLabel }; }
    var relEq = equationOfText(relExpr);
    if (relEq && relEq.gap && target.gap) {
      if (samePolyEquation(relEq.gap, target.gap)) { return { status: "match", label: relLabel }; }
      var relNear = null;
      if (target.plot) {
        try {
          var rs = plotSides(relExpr);
          if (rs.length === 1 && rs[0].sign === "=") {
            var rm = rs[0].gap, rt = target.plot.gap;
            var rd = plotCrossings(rm, ends), rw = plotCrossings(rt, ends);
            if (rd.length && rw.length) {
              rd.some(function (pl) { if (!plotThrough(rt, pl, ends)) { relNear = pl; } return relNear; });
              rw.some(function (pl) { if (!relNear && !plotThrough(rm, pl, ends)) { relNear = pl; } return relNear; });
            } else if (rd.length) {
              rd.some(function (pl) { if (!plotThrough(rt, pl, ends)) { relNear = pl; } return relNear; });
            }
          }
        } catch (error) { relNear = null; }
      }
      var relWhere = relNear ? ": the two differ near (" + Math.round(relNear[0] * 100) / 100 + ", " + Math.round(relNear[1] * 100) / 100 + ")." : ".";
      return { status: "mismatch", label: relLabel,
        note: "key_figure draws the curve " + item.raw.relation + ", and the answer is " + plainMath(target.said || stated || "") + relWhere + showCurve };
    }
    if (!target.plot) { return { status: "unreadable", label: relLabel }; }
    var sides;
    try { sides = plotSides(relExpr); } catch (error) { return { status: "unreadable", label: relLabel }; }
    if (sides.length !== 1 || sides[0].sign !== "=") { return { status: "unreadable", label: relLabel }; }
    var mine = sides[0].gap, theirs = target.plot.gap;
    var drawn = plotCrossings(mine, ends), wanted = plotCrossings(theirs, ends), offRel = null;
    if (drawn.length && wanted.length) {
      drawn.some(function (place) { if (!plotThrough(theirs, place, ends)) { offRel = place; } return offRel; });
      wanted.some(function (place) { if (!offRel && !plotThrough(mine, place, ends)) { offRel = place; } return offRel; });
    } else if (drawn.length && !wanted.length) {
      drawn.some(function (place) { if (!plotThrough(theirs, place, ends)) { offRel = place; } return offRel; });
    } else {
      return { status: "unreadable", label: relLabel };
    }
    if (!offRel) {
      return { status: "unverified", label: relLabel,
        doubt: "key_figure draws the curve " + relLabel + ", and the kit cannot verify symbolically that it matches " + plainMath(target.said || stated || "") + ". Check it by hand." };
    }
    return { status: "mismatch", label: relLabel,
      note: "key_figure draws the curve " + item.raw.relation + ", and the answer is " + stated + ": the two differ near (" +
        Math.round(offRel[0] * 100) / 100 + ", " + Math.round(offRel[1] * 100) / 100 + ")." + showCurve };
  }
  // Compare the plotted points, lines and curves with the checked answer.
  function keyTies(problem, answered, kept) {
    var out = { notes: [], doubts: [], seen: problem.key_figure }, key = problem.key_figure, sheet = problem.figure && typeof problem.figure === "object" ? problem.figure : {};
    if (!key || typeof key !== "object" || !has(key, "plane")) { return out; }
    plotTies(problem, key, sheet, out);
    var points = addedTo(sheet.points, key.points), lines = addedTo(sheet.lines, key.lines), curves = addedTo(sheet.curves, key.curves);
    var keptList = keptPoints(kept);
    if (answered instanceof Tuple && !answered.vector && answered.items.length === 2) {
      var named = points.filter(function (point) { return Array.isArray(point) && typeof point[2] === "string" && point[2].indexOf("{}") >= 0; });
      var plottedSingle = points.filter(function (point) { return Array.isArray(point) && pictured(point[0]) && pictured(point[1]); });
      if (named.length || plottedSingle.length === 1) {
        (named.length ? named : plottedSingle).forEach(function (point) {
          var x = pictured(point[0]), y = pictured(point[1]);
          if (!x || !y) { return; }
          out.seen = without(out.seen, "points", point);
          if (!samePoint([x, y], answered.items)) {
            out.notes.push("key_figure plots " + onPlane(x, y) + ", and the answer is " + plainMath(answered.tex()) + ". The key's picture has to show the answer: plot the point where the answer is.");
          }
        });
      } else if (plottedSingle.length > 1) {
        var matchesSingle = [], nonMatchesSingle = [];
        plottedSingle.forEach(function (point) {
          var x = pictured(point[0]), y = pictured(point[1]);
          if (samePoint([x, y], answered.items)) { matchesSingle.push({ point: point, x: x, y: y }); }
          else { nonMatchesSingle.push({ point: point, x: x, y: y }); }
        });
        matchesSingle.forEach(function (m) { out.seen = without(out.seen, "points", m.point); });
        if (!matchesSingle.length) {
          var badSingle = nonMatchesSingle.filter(function (m) { return !isHelperPoint(m.point, m.x, m.y, sheet, keptList, false); });
          if (badSingle.length) {
            badSingle.forEach(function (m) { out.seen = without(out.seen, "points", m.point); });
            out.notes.push("key_figure plots " + listed(badSingle.map(function (m) { return onPlane(m.x, m.y); })) + ", and none of them is the answer, " + plainMath(answered.tex()) + ". The key's picture has to show the answer: plot the point where the answer is.");
          }
        } else {
          if (matchesSingle.length > 1) {
            out.notes.push("key_figure plots " + onPlane(matchesSingle[0].x, matchesSingle[0].y) + " more than once. Plot the answer point once: " + plainMath(answered.tex()) + ".");
          }
          nonMatchesSingle.forEach(function (extra) {
            if (isHelperPoint(extra.point, extra.x, extra.y, sheet, keptList, true)) {
              out.seen = without(out.seen, "points", extra.point);
            } else if (!pointOnAnyLine(extra.x, extra.y, key.lines)) {
              out.seen = without(out.seen, "points", extra.point);
              out.doubts.push("key_figure also plots " + onPlane(extra.x, extra.y) + ", which is not the answer, " + plainMath(answered.tex()) + ". Mark the answer point with \"{}\" or remove the extra point.");
            }
          });
        }
      }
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
    // Several points, as the corners of a figure moved or turned are: check every plotted point regardless of count,
    // tracking duplicates and missing answer points, while preserving legitimate helpers.
    var corners = severalPoints(answered);
    if (corners) {
      var among = function (x, y) { return corners.some(function (corner) { return samePoint([x, y], corner); }); };
      var listedCorners = corners.map(function (corner) { return onPlane(corner[0], corner[1]); }).join(", ");
      var plotted = points.filter(function (point) { return Array.isArray(point) && pictured(point[0]) && pictured(point[1]); });
      var used = corners.map(function () { return false; }), duplicates = [], extras = [];
      plotted.forEach(function (point) {
        var x = pictured(point[0]), y = pictured(point[1]);
        var free = -1, seenAny = false;
        for (var i = 0; i < corners.length; i++) {
          if (samePoint([x, y], corners[i])) {
            seenAny = true;
            if (!used[i]) { free = i; break; }
          }
        }
        if (free >= 0) { used[free] = true; out.seen = without(out.seen, "points", point); }
        else if (seenAny) { duplicates.push({ point: point, x: x, y: y }); out.seen = without(out.seen, "points", point); }
        else { extras.push({ point: point, x: x, y: y }); }
      });
      var missing = corners.filter(function (_, i) { return !used[i]; }), matched = corners.length - missing.length;
      extras.forEach(function (extra) {
        out.seen = without(out.seen, "points", extra.point);
        if (!isHelperPoint(extra.point, extra.x, extra.y, sheet, keptList, missing.length === 0)) {
          out.notes.push("key_figure plots " + onPlane(extra.x, extra.y) + ", which is not one of the answer's points: " + listedCorners + ". The key's picture has to show the answer.");
        }
      });
      duplicates.forEach(function (dup) {
        out.notes.push("key_figure plots " + onPlane(dup.x, dup.y) + " more than once" +
          (missing.length ? " and leaves out " + missing.map(function (c) { return onPlane(c[0], c[1]); }).join(", ") : "") +
          ". Plot each point of the answer once: " + listedCorners + ".");
      });
      if (matched > 0 && missing.length > 0 && !duplicates.length && !out.notes.length) {
        out.doubts.push("key_figure plots only " + matched + " of the " + corners.length + " answer points, leaving out " +
          missing.map(function (c) { return onPlane(c[0], c[1]); }).join(", ") + ". Plot every point of the answer: " + listedCorners + ".");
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
    // y = 2x + 1, or the polynomial alone: what is zero along the graph. Check all added lines and curves together.
    var stated = typeof problem.answer === "string" ? problem.answer : null;
    if (typeof answered === "string" && /^[^=<>≤≥]+=[^=<>≤≥]+$/.test(answered)) {
      try { var halves = answered.split("="); answered = new Equation(new Expr(readMath(halves[0])), new Expr(readMath(halves[1]))); } catch (error) { /* not one to draw */ }
    }
    var gap = null, said = "";
    if (answered instanceof Equation && !answered.names.length && answered.gap.letters().every(function (name) { return name === "x" || name === "y"; })) { gap = answered.gap; said = answered.tex(); }
    if (answered instanceof Poly && answered.letters().join("") === "x" && plainNumbers(answered)) { gap = P("y").sub(answered); said = "y = " + answered.tex(); }
    var answerPlot = stated !== null ? plotStated(stated) : said ? plotStated(plainMath(said)) : null;
    if (!gap && listedLinesDrawn(problem, lines, stated, kept, out)) { return out; }
    if (!gap && !answerPlot) { return out; }
    var addedItems = [];
    lines.forEach(function (line) { if (Array.isArray(line) && lineThrough(line)) { addedItems.push({ kind: "line", field: "lines", raw: line }); } });
    curves.forEach(function (curve) {
      if (!curve || typeof curve !== "object") { return; }
      if (Array.isArray(curve.poly)) { addedItems.push({ kind: "poly", field: "curves", raw: curve }); }
      else if (curve.fn !== undefined) { addedItems.push({ kind: "fn", field: "curves", raw: curve }); }
      else if (curve.relation !== undefined) { addedItems.push({ kind: "relation", field: "curves", raw: curve }); }
    });
    // A segment or ray that lies on the answer's own graph is checked: its numbers need no other source.
    if (gap && gap.letters().length === 2) {
      ["segments", "rays"].forEach(function (kind) { addedTo(sheet[kind], key[kind]).forEach(function (row) {
        if (Array.isArray(row) && lineThrough(row) && drawsLine(gap, row)) { out.seen = without(out.seen, kind, row); }
      }); });
    }
    if (!addedItems.length) { return out; }
    var ends = null;
    try { ends = key.plane.map(function (span) { return [plotNumber(span[0]).at, plotNumber(span[1]).at]; }); } catch (error) { ends = null; }
    var values = { given: problem.given, kept: kept || {} };
    var target = { gap: gap, plot: answerPlot, said: said || stated || "" };
    var answerDesc = said ? plainMath(said) : stated || "";
    var matches = [], mismatches = [], unverified = [];
    addedItems.forEach(function (item) {
      var res = checkGraphItem(item, target, ends, values, stated !== null ? stated : answerDesc);
      res.item = item;
      if (res.status === "match" || res.status === "unreadable") {
        out.seen = without(out.seen, item.field, item.raw);
        if (res.status === "match") { matches.push(res); }
      } else if (res.status === "unverified") {
        out.seen = without(out.seen, item.field, item.raw);
        unverified.push(res);
      } else {
        mismatches.push(res);
      }
    });
    if (!mismatches.length) {
      unverified.forEach(function (u) { if (u.doubt) { out.doubts.push(u.doubt); } });
      return out;
    }
    var supported = supportedGraphsFor(problem, kept);
    var isSupported = function (extra) {
      return supported.some(function (g) {
        var r = checkGraphItem(extra.item, g, ends, values, stated !== null ? stated : g.said);
        return r.status === "match" || r.status === "unverified";
      });
    };
    // G7: when the answer is a pure horizontal/vertical line (e.g. asymptote y = -3 or axis x = 2),
    // accept drawn curve(s) that match graphs printed in the problem's words or solution.
    if (!matches.length && !unverified.length && target.gap && target.gap.letters().length === 1 && mismatches.every(isSupported)) {
      mismatches.forEach(function (m) { out.seen = without(out.seen, m.item.field, m.item.raw); });
      return out;
    }
    if (addedItems.length === 1) {
      out.seen = without(out.seen, mismatches[0].item.field, mismatches[0].item.raw);
      out.notes.push(mismatches[0].note);
      return out;
    }
    if (!matches.length && !unverified.length) {
      mismatches.forEach(function (m) { out.seen = without(out.seen, m.item.field, m.item.raw); });
      out.notes.push("key_figure draws " + listed(mismatches.map(function (m) { return m.label; })) + ", and none of them is the answer, " + answerDesc + ". The key's picture has to show the answer.");
      return out;
    }
    unverified.forEach(function (u) { if (u.doubt) { out.doubts.push(u.doubt); } });
    mismatches.forEach(function (extra) {
      out.seen = without(out.seen, extra.item.field, extra.item.raw);
      if (isSupported(extra)) { return; }
      out.doubts.push("key_figure also draws " + extra.label + ", which is neither the answer (" + answerDesc + ") nor a graph printed in the problem's words or solution. Remove it if it does not belong, or print it in the solution or look_for.");
    });
    return out;
  }

  function drawsLine(gap, row) { return checkGraphItem({ kind: "line", raw: row }, { gap: gap }, null, {}, "").status === "match"; }
  // An answer that lists lines, x = 2, y = 1. True only when every line the key draws is one of them, or is printed in the
  // words, and each of them is drawn or is an axis, which the plane draws itself. Anything else is left to the other checks:
  // x = 2, y = 3 is also the answer to a system, whose key draws two other lines.
  function listedLinesDrawn(problem, lines, stated, kept, out) {
    var parts = typeof stated === "string" ? splitTop(stated.trim(), true) : null;
    var rows = lines.filter(function (line) { return Array.isArray(line) && lineThrough(line); });
    if (!parts || parts.length < 2 || !rows.length) { return false; }
    var wanted = parts.map(function (part) { return part.indexOf("=") >= 0 ? equationOfText(part) : null; });
    if (!wanted.every(function (eq) { return eq && eq.gap && eq.gap.letters().length && termsOf(eq.gap).every(function (t) { return degreeOf(t) <= 1; }); })) { return false; }
    var on = function (eq) { return function (row) { return !!eq.gap && drawsLine(eq.gap, row); }; };
    var printed = supportedGraphsFor(problem, kept), axes = [[0, 0, 1, 0], [0, 0, 0, 1]];
    if (!wanted.some(function (eq) { return rows.some(on(eq)); })) { return false; }
    if (!wanted.every(function (eq) { return rows.concat(axes).some(on(eq)); })) { return false; }
    if (!rows.every(function (row) { return wanted.concat(printed).some(function (eq) { return on(eq)(row); }); })) { return false; }
    rows.forEach(function (row) { out.seen = without(out.seen, "lines", row); });
    return true;
  }

  // G2: Number line points verified bidirectionally against scalar or numeric-list answers (keeping kept/given helpers).
  function numberLineTies(problem, answered, kept, out) {
    var key = problem.key_figure, sheet = problem.figure && typeof problem.figure === "object" ? problem.figure : {};
    if (!key || typeof key !== "object" || !has(key, "line") || !Array.isArray(key.points)) { return; }
    var values = { given: problem.given, kept: kept || {} };
    var keyExp = key, sheetExp = sheet;
    try { keyExp = fillFigure(withAnswer(key, problem.answer), values); } catch (error) { keyExp = key; }
    try { sheetExp = fillFigure(sheet, { given: problem.given }); } catch (error) { sheetExp = sheet; }
    var sheetPts = Array.isArray(sheet.points) ? sheet.points : [];
    var sheetExpPts = Array.isArray(sheetExp.points) ? sheetExp.points : [];
    var sheetExpJson = sheetExpPts.map(function (it) { return JSON.stringify(it); });
    var addedEntries = [], allPlotted = [];
    (Array.isArray(key.points) ? key.points : []).forEach(function (origPt, idx) {
      var expPt = Array.isArray(keyExp.points) ? keyExp.points[idx] : origPt;
      var raw = Array.isArray(expPt) ? expPt[0] : (expPt && typeof expPt === "object" ? expPt.at : expPt);
      var num = pictured(raw);
      if (!num) { return; }
      var isAdded = sheetExpJson.indexOf(JSON.stringify(expPt)) < 0 && sheetPts.map(function (it) { return JSON.stringify(it); }).indexOf(JSON.stringify(origPt)) < 0;
      var entry = { orig: origPt, value: num, isAdded: isAdded };
      allPlotted.push(entry);
      if (isAdded) { addedEntries.push(entry); }
    });
    if (!addedEntries.length) { return; }
    var want = [];
    if (answered instanceof F) { want = [answered]; }
    else if (answered instanceof List && answered.items.length && answered.items.every(function (v) { return v instanceof F; })) { want = answered.items; }
    else if (typeof problem.answer === "string") {
      var parsed = readValue(problem.answer);
      if (parsed instanceof F) { want = [parsed]; }
    }
    if (!want.length) { return; }
    var helpers = [], keptValues = [];
    Object.keys(kept || {}).forEach(function (name) {
      var entry = kept[name];
      var v = entry && typeof entry.text === "string" ? readValue(entry.text) : null;
      if (v instanceof F) { helpers.push(v); keptValues.push(v); }
    });
    Object.keys(problem.given && typeof problem.given === "object" ? problem.given : {}).forEach(function (name) {
      var gval = problem.given[name];
      if (Array.isArray(gval) || (gval && typeof gval === "object")) { return; }
      var v = pictured(gval);
      if (v) { helpers.push(v); }
    });
    helpers.push(F(0));
    var used = want.map(function () { return false; }), wrong = [], duplicates = [];
    allPlotted.forEach(function (p) {
      var free = -1, seenAny = false;
      for (var i = 0; i < want.length; i++) {
        if (want[i].eq(p.value)) {
          seenAny = true;
          if (!used[i]) { free = i; break; }
        }
      }
      if (free >= 0) { used[free] = true; }
      else if (p.isAdded && seenAny) { duplicates.push(p.value); }
      else if (p.isAdded && !helpers.some(function (h) { return h.eq(p.value); })) { wrong.push(p.value); }
    });
    var missing = want.filter(function (_, i) { return !used[i]; });
    // Which answers are plotted, and what else is, is in the words: only a wrong point where one number is asked, or where none is right, is a fact.
    var span = Array.isArray(key.line) ? key.line.map(pictured) : [], off = span[0] && span[1] && !want.some(function (v) { return !v.lt(span[0]) && !v.gt(span[1]); });
    duplicates = [];
    if (want.length > 1 ? missing.length < want.length : off && !wrong.length) { if (!wrong.length) { addedEntries.forEach(function (p) { out.seen = without(out.seen, "points", p.orig); }); } return; }
    addedEntries.forEach(function (p) { out.seen = without(out.seen, "points", p.orig); });
    // A value the check kept is the author's word for a point that is not the answer.
    if (!wrong.length && missing.length === want.length && addedEntries.some(function (p) { return keptValues.some(function (v) { return v.eq(p.value); }); })) { return; }
    if (wrong.length || missing.length || duplicates.length) {
      var parts = [];
      if (wrong.length) { parts.push("plots " + listed(wrong.map(function (v) { return show(v); }))); }
      if (duplicates.length) { parts.push("repeats " + listed(duplicates.map(function (v) { return show(v); }))); }
      if (missing.length) { parts.push("leaves out " + listed(missing.map(function (v) { return show(v); }))); }
      out.notes.push("key_figure " + listed(parts) + " on the number line, and the answer is " + listed(want.map(function (v) { return show(v); })) +
        ". The key's picture has to show the answer.");
    }
  }

  // G2: Shaded fraction/decimal/percent bar, grid, or shape verified using the actual string/list schema (no English heuristics).
  function parseShadedItem(raw) {
    if (typeof raw !== "string") { return null; }
    var text = raw.trim(), m, n, d;
    if ((m = /^(\d+)\/(\d+)$/.exec(text))) { n = Number(m[1]); d = Number(m[2]); }
    else if ((m = /^(\d+)%$/.exec(text))) { n = Number(m[1]); d = 100; }
    else if ((m = /^(\d*)\.(\d{1,2})$/.exec(text))) { d = m[2].length === 1 ? 10 : 100; n = Number(m[1] || 0) * d + Number(m[2]); }
    else { return null; }
    if (!Number.isInteger(n) || !Number.isInteger(d) || n < 0 || d <= 0) { return null; }
    var on = F(n), parts = F(d);
    return { on: on, parts: parts, ratio: on.div(parts), raw: text };
  }
  function shadedTies(problem, answered, out) {
    var key = problem.key_figure, sheet = problem.figure && typeof problem.figure === "object" ? problem.figure : {};
    if (!key || typeof key !== "object" || key.shaded === undefined || key.unequal === true || sheet.unequal === true) { return; }
    var values = { given: problem.given };
    var keyExp = key, sheetExp = sheet;
    try { keyExp = fillFigure(withAnswer(key, problem.answer), values); } catch (error) { keyExp = key; }
    try { sheetExp = fillFigure(sheet, values); } catch (error) { sheetExp = sheet; }
    var rawKey = Array.isArray(keyExp.shaded) ? keyExp.shaded : [keyExp.shaded];
    var rawSheet = sheetExp.shaded === undefined ? [] : (Array.isArray(sheetExp.shaded) ? sheetExp.shaded : [sheetExp.shaded]);
    var keyItems = rawKey.map(parseShadedItem), sheetItems = rawSheet.map(parseShadedItem);
    if (!keyItems.length || keyItems.some(function (x) { return !x; }) || sheetItems.some(function (x) { return !x; })) { return; }
    var ans = answered instanceof F ? answered : (typeof problem.answer === "string" ? readValue(problem.answer) : null);
    if (!(ans instanceof F)) { return; }
    var givenFracs = [];
    Object.keys(problem.given && typeof problem.given === "object" ? problem.given : {}).forEach(function (name) {
      var parsed = parseShadedItem(problem.given[name]);
      if (parsed) { givenFracs.push(parsed); }
    });
    function matchesAnswer(item, sheetItem) {
      if (item.ratio.eq(ans)) { return true; }
      if (ans.d === 1n && ans.n >= 0n && item.on.eq(ans)) {
        if (sheetItem) { return item.parts.eq(sheetItem.parts); }
        if (givenFracs.length === 1) { return item.ratio.eq(givenFracs[0].ratio) && item.parts.eq(givenFracs[0].parts); }
        return item.on.lte(item.parts.mul(4));
      }
      return false;
    }
    if (sheetItems.length === keyItems.length) {
      var changedIdx = [], unchangedBlankIdx = [];
      for (var i = 0; i < keyItems.length; i++) {
        if (!keyItems[i].on.eq(sheetItems[i].on) || !keyItems[i].parts.eq(sheetItems[i].parts)) {
          changedIdx.push(i);
        } else if (sheetItems[i].on.eq(0) && keyItems[i].on.eq(0) && keyItems[i].parts.eq(sheetItems[i].parts)) {
          unchangedBlankIdx.push(i);
        }
      }
      if (changedIdx.length) {
        var before = out.seen;
        out.seen = without(out.seen, "shaded");
        changedIdx.forEach(function (idx) {
          if (!matchesAnswer(keyItems[idx], sheetItems[idx])) { out.seen = before; }
        });
      } else if (unchangedBlankIdx.length && unchangedBlankIdx.length < sheetItems.length && !ans.eq(0)) {
        out.seen = without(out.seen, "shaded");
        out.doubts.push("key_figure leaves the blank shaded target " + keyItems[unchangedBlankIdx[0]].raw +
          " unshaded while the answer is " + show(ans) + ". Shade the target with \"{}\" if it should show the answer.");
      }
      return;
    }
    if (!sheetItems.length && keyItems.length === 1) {
      if (matchesAnswer(keyItems[0], null)) { out.seen = without(out.seen, "shaded"); }
      return;
    }
    if (keyItems.length > sheetItems.length) {
      var addedItems = keyItems.slice(sheetItems.length);
      if (addedItems.every(function (it) { return matchesAnswer(it, null); })) { out.seen = without(out.seen, "shaded"); }
    }
  }

  // G2: Verify labelled data displays (bar_graph/bars, line_plot, histogram, scatter points, clock) against problem data/answer.
  function dataPictureTies(problem, answered, kept, out) {
    var key = problem.key_figure, sheet = problem.figure && typeof problem.figure === "object" ? problem.figure : {};
    if (!key || typeof key !== "object") { return; }
    var values = { given: problem.given, kept: kept || {} };
    var expanded = key, sheetExpanded = sheet;
    try { expanded = fillFigure(withAnswer(key, problem.answer), values); } catch (error) { expanded = key; }
    try { sheetExpanded = fillFigure(sheet, { given: problem.given }); } catch (error) { sheetExpanded = sheet; }
    function escapeRe(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
    function filledPromptLines() {
      var lines = [];
      var text = problem.text;
      if (!text || typeof text !== "object") { return lines; }
      Object.keys(text).forEach(function (lang) {
        [].concat(text[lang]).forEach(function (line) {
          try { lines.push(fill(String(line), { given: givenIn(problem.given, lang), kept: values.kept })); }
          catch (error) { lines.push(String(line)); }
        });
      });
      return lines;
    }
    function exactNumList(arr) {
      if (!Array.isArray(arr) || !arr.length) { return null; }
      var res = [];
      for (var i = 0; i < arr.length; i++) {
        var v = pictured(arr[i]);
        if (!v) { return null; }
        res.push(v);
      }
      return res;
    }
    function numKey(v) { return show(v); }
    function sameMultiset(a, b) {
      if (a.length !== b.length) { return false; }
      var ka = a.map(numKey).sort(), kb = b.map(numKey).sort();
      return ka.every(function (v, i) { return v === kb[i]; });
    }
    function sameNumList(a, b) {
      return a.length === b.length && a.every(function (v, i) { return v.eq(b[i]); });
    }
    function givenDataArrays(excludeList) {
      var g = problem.given && typeof problem.given === "object" ? problem.given : {};
      var found = [];
      Object.keys(g).forEach(function (name) {
        var nums = exactNumList(g[name]);
        if (nums && nums.length >= 2 && !(excludeList && sameNumList(nums, excludeList))) {
          found.push({ name: name, nums: nums });
        }
      });
      return found;
    }
    function singleGivenDataArray(excludeList) {
      var found = givenDataArrays(excludeList);
      return found.length === 1 ? found[0].nums : null;
    }
    // 1. bar_graph / bars vs nested given object, top-level given keys, template labels, or unambiguous prompt pairs
    var barKey = Array.isArray(expanded.bar_graph) ? "bar_graph" : (Array.isArray(expanded.bars) ? "bars" : null);
    if (barKey && JSON.stringify(expanded[barKey]) !== JSON.stringify(sheetExpanded[barKey])) {
      var bars = expanded[barKey].filter(function (row) { return Array.isArray(row) && row.length >= 2 && typeof row[0] === "string"; });
      var lines = filledPromptLines();
      if (bars.length >= 1) {
        var barIssues = [], barMatched = 0, numberFirst = false;
        var seenBarKeys = {};
        bars.forEach(function (row) { seenBarKeys[row[0].trim().toLowerCase()] = true; });
        if (Array.isArray(sheetExpanded[barKey])) {
          sheetExpanded[barKey].forEach(function (srow) {
            if (Array.isArray(srow) && typeof srow[0] === "string") {
              var slbl = srow[0].trim();
              if (slbl && !seenBarKeys[slbl.toLowerCase()]) { barIssues.push("bar for " + slbl + " is missing"); }
            }
          });
        }
        var gObjBar = problem.given && typeof problem.given === "object" ? problem.given : {};
        var nestedBar = null;
        Object.keys(gObjBar).some(function (k) {
          var v = gObjBar[k];
          if (v && typeof v === "object" && !Array.isArray(v) && bars.every(function (row) { return has(v, row[0].trim()) && pictured(v[row[0].trim()]); })) {
            nestedBar = v; return true;
          }
          return false;
        });
        var topLevelBar = null;
        if (!nestedBar && bars.length >= 2) {
          var gNumKeys = {};
          Object.keys(gObjBar).forEach(function (k) {
            var v = pictured(gObjBar[k]);
            if (v) { gNumKeys[k.toLowerCase()] = { name: k, val: v }; }
          });
          if (bars.every(function (row) { var g = gNumKeys[row[0].trim().toLowerCase()], v = pictured(row[1]); return g && v && g.val.eq(v); })) {   // named like the givens: a match clears
            topLevelBar = gNumKeys;
          }
        }
        if (nestedBar) {
          bars.forEach(function (row) {
            var lbl = row[0].trim(), val = pictured(row[1]), want = pictured(nestedBar[lbl]);
            if (!val || !want) { return; }
            barMatched++;
            if (!want.eq(val)) { barIssues.push(lbl + " is drawn as " + show(val) + " instead of " + show(want)); }
          });
          Object.keys(nestedBar).forEach(function (k) {
            if (pictured(nestedBar[k]) && !seenBarKeys[k.trim().toLowerCase()]) {
              barIssues.push("bar for " + k + " is missing");
            }
          });
        } else if (topLevelBar) {
          bars.forEach(function (row) {
            var lbl = row[0].trim(), val = pictured(row[1]), want = topLevelBar[lbl.toLowerCase()].val;
            if (!val) { return; }
            barMatched++;
            if (!want.eq(val)) { barIssues.push(lbl + " is drawn as " + show(val) + " instead of " + show(want)); }
          });
        } else if (lines.length) {
          var joined = lines.join(" ; ");
          bars.forEach(function (row) {
            var lbl = row[0].trim(), val = pictured(row[1]);
            if (!lbl || !val) { return; }
            var reAfter = new RegExp("(^|[^A-Za-z])" + escapeRe(lbl) + "\\s*[:=]?\\s*(-?\\d+(?:\\.\\d+)?)(?![\\w])", "gi");
            var hits = [], m;
            while ((m = reAfter.exec(joined)) !== null) {
              var hv = pictured(m[2]);
              if (hv) { hits.push(hv); }
            }
            if (!hits.length) {
              var reBefore = new RegExp("(^|[^\\w.])(-?\\d+(?:\\.\\d+)?)\\s+" + escapeRe(lbl) + "(?![A-Za-z])", "gi");
              numberFirst = true;
              while ((m = reBefore.exec(joined)) !== null) {
                var hb = pictured(m[2]);
                if (hb) { hits.push(hb); }
              }
            }
            var uniq = [];
            hits.forEach(function (hv) { if (!uniq.some(function (u) { return u.eq(hv); })) { uniq.push(hv); } });
            if (uniq.length === 1) {
              barMatched++;
              if (!uniq[0].eq(val)) {
                barIssues.push(lbl + " is drawn as " + show(val) + " instead of " + show(uniq[0]));
              }
            }
          });
        }
        if (barIssues.length && (sheetExpanded[barKey] || numberFirst)) { /* the words may change the data */ }
        else if (barIssues.length) {
          out.seen = clearField(out.seen, barKey);
          out.notes.push("key_figure draws a bar graph where " + listed(barIssues) + ". The key's picture must match the problem's data.");
        } else if (barMatched === bars.length) {
          out.seen = clearField(out.seen, barKey);
        }
      }
    }
    // 2. line_plot vs single numeric given array (clearField preserves scale/step in SCALES)
    if (Array.isArray(expanded.line_plot) && JSON.stringify(expanded.line_plot) !== JSON.stringify(sheetExpanded.line_plot)) {
      var lpNums = exactNumList(expanded.line_plot);
      var lpData = singleGivenDataArray();
      if (lpNums && lpData && (!sheetExpanded.line_plot || sameMultiset(lpNums, lpData))) {
        out.seen = clearField(out.seen, "line_plot");
        if (!sameMultiset(lpNums, lpData)) {
          out.notes.push("key_figure draws line_plot [" + lpNums.map(numKey).join(", ") + "], which does not match the given data [" + lpData.map(numKey).join(", ") + "].");
        }
      }
    }
    // 3. histogram + edges vs explicit raw-data or pre-binned-counts binding (from check expression/name, never length or key match)
    if (Array.isArray(expanded.histogram) && Array.isArray(expanded.edges) &&
        JSON.stringify(expanded.histogram) !== JSON.stringify(sheetExpanded.histogram)) {
      var hCounts = exactNumList(expanded.histogram), hEdges = exactNumList(expanded.edges);
      if (hCounts && hEdges && hEdges.length === hCounts.length + 1) {
        var binOk = hEdges.every(function (e, i) { return i === 0 || e.gt(hEdges[i - 1]); });
        var hCandidates = givenDataArrays(hEdges);
        if (binOk && hCandidates.length === 1) {
          var gName = hCandidates[0].name, hData = hCandidates[0].nums;
          var checkCode = [problem.check, problem.cross_check].filter(Boolean).join("\n");
          var gRef = "given(?:\\.\\s*" + escapeRe(gName) + "\\b|\\[\\s*[\"']" + escapeRe(gName) + "[\"']\\s*\\])";
          var hasRawCall = new RegExp("(?:histogram|Data|filter|select|len|mean|median|quartiles|mad|sort|min|max|variance|sample_variance)\\s*\\(\\s*" + gRef).test(checkCode);
          var isCountName = /^(?:counts?|freq(?:uenc(?:y|ies))?|bin_?counts?|bar_?counts?|class_?counts?|shares?)$/i.test(gName);
          var directKeyBind = JSON.stringify(key.histogram).indexOf("{given." + gName + "}") >= 0;
          var role = (hasRawCall && !isCountName) ? "raw" : ((isCountName || directKeyBind) && !hasRawCall) ? "binned" : "ambiguous";
          var seenHist = out.seen;
          out.seen = clearField(out.seen, "histogram");
          if (role === "binned") {
            if (!sameNumList(hCounts, hData)) {
              out.notes.push("key_figure draws histogram counts [" + hCounts.map(numKey).join(", ") + "], and the given counts are [" + hData.map(numKey).join(", ") + "].");
            }
          } else if (role === "raw") {
            var expected = hCounts.map(function () { return 0; }), outside = [];
            hData.forEach(function (v) {
              var placed = false;
              for (var i = 0; i < hCounts.length; i++) {
                var lo = hEdges[i], hi = hEdges[i + 1];
                var inBin = i === hCounts.length - 1 ? (!v.lt(lo) && !v.gt(hi)) : (!v.lt(lo) && v.lt(hi));
                if (inBin) { expected[i]++; placed = true; break; }
              }
              if (!placed) { outside.push(v); }
            });
            if (outside.length) {
              /* out-of-range observations may be intentionally omitted; open gap matching prior behavior */
            } else {
              var exactCounts = expected.every(function (e, i) { return hCounts[i].eq(F(e)); });
              var totalN = F(hData.length);
              var exactShares = expected.every(function (e, i) {
                var share = F(e).div(totalN);
                return hCounts[i].eq(share) || (expanded.unit === "%" && hCounts[i].eq(share.mul(100)));
              });
              if (!exactCounts && !exactShares && (sheetExpanded.histogram || givenDataArrays().length !== 1)) { out.seen = seenHist; }
              else if (!exactCounts && !exactShares) {
                out.notes.push("key_figure draws histogram counts [" + hCounts.map(numKey).join(", ") + "], and the given data in those intervals give [" + expected.join(", ") + "].");
              }
            }
          } else if (!sameNumList(hCounts, hData) && !hCounts.every(function (c, i) {
            return c.eq(F(hData.filter(function (v) { return !v.lt(hEdges[i]) && (v.lt(hEdges[i + 1]) || (i === hCounts.length - 1 && v.eq(hEdges[i + 1]))); }).length));
          })) {
            out.doubts.push("key_figure draws histogram counts [" + hCounts.map(numKey).join(", ") + "], and the kit cannot tell from given." + gName + " whether those values are raw observations or pre-binned counts. Check the histogram counts by hand.");
          }
        }
      }
    }
    // 4. scatter plot points on a plane vs paired given x/y arrays (preserves pre-filled helpers on worksheet)
    var isPointAnswer = (answered instanceof Tuple && !answered.vector && answered.items.length === 2) || !!severalPoints(answered);
    if (!isPointAnswer && has(expanded, "plane") && Array.isArray(expanded.points) &&
        JSON.stringify(expanded.points) !== JSON.stringify(sheetExpanded.points)) {
      var gObj = problem.given && typeof problem.given === "object" ? problem.given : {};
      var xs = exactNumList(gObj.x), ys = exactNumList(gObj.y);
      if (xs && ys && xs.length >= 2 && xs.length === ys.length) {
        var sheetPtJsons = (Array.isArray(sheet.points) ? sheet.points : []).map(function (it) { return JSON.stringify(it); });
        var sheetExpPtJsons = (Array.isArray(sheetExpanded.points) ? sheetExpanded.points : []).map(function (it) { return JSON.stringify(it); });
        var addedPts = [];
        (Array.isArray(key.points) ? key.points : []).forEach(function (origPt, idx) {
          var expPt = expanded.points[idx];
          if (!Array.isArray(expPt) || !pictured(expPt[0]) || !pictured(expPt[1])) { return; }
          if (sheetPtJsons.indexOf(JSON.stringify(origPt)) >= 0 || sheetExpPtJsons.indexOf(JSON.stringify(expPt)) >= 0) { return; }
          addedPts.push({ orig: origPt, exp: expPt });
        });
        if (addedPts.length) {
          var gotPairs = addedPts.map(function (p) { return show(pictured(p.exp[0])) + "," + show(pictured(p.exp[1])); }).sort();
          var wantPairs = xs.map(function (x, i) { return show(x) + "," + show(ys[i]); }).sort();
          addedPts.forEach(function (p) { out.seen = without(out.seen, "points", p.orig); });
          if (gotPairs.length === wantPairs.length && !sheetExpanded.points && gotPairs.some(function (p, i) { return p !== wantPairs[i]; })) {
            out.notes.push("key_figure plots (" + addedPts.map(function (p) { return show(pictured(p.exp[0])) + ", " + show(pictured(p.exp[1])); }).join("), (") +
              "), which does not match the given pairs (" + xs.map(function (x, i) { return show(x) + ", " + show(ys[i]); }).join("), (") + ").");
          }
        }
      }
    }
    // 5. clock key vs time answer or single H:MM value in given
    if (typeof expanded.clock === "string" && expanded.clock.trim() && expanded.clock !== sheetExpanded.clock) {
      var parseClock = function (s) {
        var m = /^\s*(\d{1,2}):(\d{2})(?:\s*([ap])\.?\s*m\.?)?\s*$/i.exec(String(s));
        if (!m) { return null; }
        var hh = Number(m[1]), mm = Number(m[2]);
        if (mm < 0 || mm >= 60 || hh < 0 || hh > 23) { return null; }
        return { h12: hh % 12, m: mm, raw: m[1] + ":" + m[2] };
      };
      var kClock = parseClock(expanded.clock);
      var aClock = typeof problem.answer === "string" ? parseClock(problem.answer) : null;
      var clockLabel = "the answer";
      if (!aClock && problem.given && typeof problem.given === "object") {
        var givenTimes = [];
        Object.keys(problem.given).forEach(function (k) {
          var v = problem.given[k];
          if (typeof v === "string") {
            var pc = parseClock(v);
            if (pc) { givenTimes.push(pc); }
          }
        });
        if (givenTimes.length === 1) { aClock = givenTimes[0]; clockLabel = "the given time"; }
      }
      if (kClock && aClock && !(sheetExpanded.clock && (kClock.h12 !== aClock.h12 || kClock.m !== aClock.m))) {
        out.seen = without(out.seen, "clock");
        if (kClock.h12 !== aClock.h12 || kClock.m !== aClock.m) {
          out.notes.push("key_figure draws a clock showing " + kClock.raw + ", and " + clockLabel + " is " + aClock.raw + ". The key's picture has to show the answer.");
        }
      }
    }
  }

  // G15: Piecewise / step graph segments and curves verified bidirectionally against Structured::Pieces (constant & sloped).
  function piecewiseTies(problem, result, out) {
    var key = problem.key_figure, sheet = problem.figure && typeof problem.figure === "object" ? problem.figure : {};
    if (!key || typeof key !== "object" || !has(key, "plane")) { return; }
    var worked = result && result.worked;
    if (!worked || worked.kind !== "structured" || !worked.value || worked.value.form !== "pieces") { return; }
    var pieces = Array.isArray(worked.value.pieces) ? worked.value.pieces : [];
    if (!pieces.length) { return; }
    var expected = [];
    for (var i = 0; i < pieces.length; i++) {
      var row = pieces[i];
      if (!Array.isArray(row) || row.length !== 2) { return; }
      var expr = row[0], region = row[1];
      if (!expr || !region || !Array.isArray(region.pieces) || region.pieces.length !== 1) { return; }
      var pieceVal = fromEngine(expr), piecePoly = pieceVal instanceof F ? P(String(pieceVal)) : (pieceVal instanceof Poly && pieceVal.letters().every(function (l) { return l === "x"; }) ? pieceVal : null);
      if (!piecePoly) { return; }
      var iv = region.pieces[0];
      if (!iv || !iv.low || !iv.high || iv.low.kind !== "rational" || iv.high.kind !== "rational") { return; }
      var lo = readValue(String(iv.low.value)), hi = readValue(String(iv.high.value));
      if (!(lo instanceof F) || !(hi instanceof F)) { return; }
      expected.push({ poly: piecePoly, isConst: !piecePoly.letters().length, desc: plainMath(piecePoly.tex()), lo: lo, hi: hi, loEnd: iv.low_in ? "closed" : "open", hiEnd: iv.high_in ? "closed" : "open", used: false });
    }
    var addedSegs = addedTo(sheet.segments, key.segments);
    var addedCurves = addedTo(sheet.curves, key.curves);
    if (!addedSegs.length && !addedCurves.length) { return; }
    var values = { given: problem.given };
    var issues = [], seenBefore = out.seen, drawnEnds = [], sloped = expected.some(function (ep) { return !ep.isConst; });
    // Where two pieces meet at one height, any dots draw the same graph.
    var meets = function (ep, x) { return expected.some(function (o) { return o !== ep && (o.lo.eq(x) || o.hi.eq(x)) && isZeroValue(P(String(ep.poly.at({ x: x }))).sub(P(String(o.poly.at({ x: x }))))); }); };
    addedSegs.forEach(function (seg) {
      if (!Array.isArray(seg) || seg.length < 4) { return; }
      var x1 = pictured(seg[0]), y1 = pictured(seg[1]), x2 = pictured(seg[2]), y2 = pictured(seg[3]);
      if (!x1 || !y1 || !x2 || !y2) { return; }
      var flip = x1.gt(x2);
      var lo = flip ? x2 : x1, hi = flip ? x1 : x2;
      var loY = flip ? y2 : y1, hiY = flip ? y1 : y2;
      var e1 = seg[4] === "open" || seg[4] === "closed" ? seg[4] : "closed";
      var e2 = seg[5] === "open" || seg[5] === "closed" ? seg[5] : "closed";
      var loEnd = flip ? e2 : e1, hiEnd = flip ? e1 : e2;
      if (seg.slice(4).indexOf("dashed") >= 0) {
        if ([y1, y2].every(function (v) { return v.eq(F(0)) || expected.some(function (ep) { return ep.isConst && ep.poly.at({ x: 0 }).eq(v); }); })) { out.seen = without(out.seen, "segments", seg); }
        return;
      }
      out.seen = without(out.seen, "segments", seg);
      drawnEnds.push({ lo: lo, hi: hi, loY: loY, hiY: hiY, loEnd: loEnd, hiEnd: hiEnd });
      function segMatches(ep) {
        if (!ep.lo.eq(lo) || !ep.hi.eq(hi)) { return false; }
        if (!termsOf(ep.poly).every(function (t) { return degreeOf(t) <= 1; })) { return false; }
        try {
          var ey1 = ep.poly.at({ x: lo }), ey2 = ep.poly.at({ x: hi });
          return ey1 instanceof F && ey2 instanceof F && ey1.eq(loY) && ey2.eq(hiY);
        } catch (error) { return false; }
      }
      var matchIdx = -1;
      for (var j = 0; j < expected.length; j++) {
        var ep = expected[j];
        if (!ep.used && segMatches(ep) && (ep.loEnd === loEnd || meets(ep, lo)) && (ep.hiEnd === hiEnd || meets(ep, hi))) {
          matchIdx = j; break;
        }
      }
      if (matchIdx >= 0) { expected[matchIdx].used = true; return; }
      var near = expected.filter(function (ep) { return ep.lo.eq(lo) && ep.hi.eq(hi); })[0];
      if (near) {
        if (near.isConst && !loY.eq(hiY)) {
          issues.push("segment from (" + show(lo) + ", " + show(loY) + ") to (" + show(hi) + ", " + show(hiY) + ") is not level");
        } else if (!segMatches(near)) {
          issues.push("on [" + show(lo) + ", " + show(hi) + "] the segment does not lie on y = " + near.desc);
        } else {
          issues.push("on [" + show(lo) + ", " + show(hi) + "] the endpoints are (" + loEnd + ", " + hiEnd + ") instead of (" + near.loEnd + ", " + near.hiEnd + ")");
        }
      } else {
        issues.push("segment [" + show(lo) + ", " + show(hi) + "] does not match any piece of the answer");
      }
    });
    addedCurves.forEach(function (curve) {
      if (!curve || typeof curve !== "object" || curve.fn === undefined) { return; }
      var fnExpr = expandExpr(curve.fn, values, problem.answer);
      if (fnExpr === null) { return; }
      var curvePoly = polyOfExpression(plainMarks(plotText(fnExpr)).replace(PLOT_LEAD.x, ""));
      var lo = pictured(typeof curve.from === "string" ? fill(curve.from, values) : curve.from);
      var hi = pictured(typeof curve.to === "string" ? fill(curve.to, values) : curve.to);
      if (!curvePoly || !lo || !hi) { return; }
      if (!sloped && curvePoly.letters().length) { return; }   // a line beside a step graph is no step
      out.seen = without(out.seen, "curves", curve);
      var curveDesc = plainMath(curvePoly.tex());
      var ends = Array.isArray(curve.ends) && curve.ends.length === 2 ? curve.ends : null;
      if (ends && !curve.dashed) { drawnEnds.push({ lo: lo, hi: hi, loY: polyOf(curvePoly).at({ x: lo }), hiY: polyOf(curvePoly).at({ x: hi }), loEnd: ends[0], hiEnd: ends[1] }); }
      var matchIdx = -1;
      for (var j = 0; j < expected.length; j++) {
        var ep = expected[j];
        if (!ep.used && ep.lo.eq(lo) && ep.hi.eq(hi) && isZeroValue(curvePoly.sub(ep.poly)) && (!ends || ((ep.loEnd === ends[0] || meets(ep, lo)) && (ep.hiEnd === ends[1] || meets(ep, hi))))) {
          matchIdx = j; break;
        }
      }
      if (matchIdx >= 0) { expected[matchIdx].used = true; return; }
      var near = expected.filter(function (ep) { return ep.lo.eq(lo) && ep.hi.eq(hi); })[0];
      if (near) {
        issues.push("curve on [" + show(lo) + ", " + show(hi) + "] draws y = " + curveDesc + (ends ? " (" + ends.join(", ") + ")" : "") +
          " instead of y = " + near.desc + " (" + near.loEnd + ", " + near.hiEnd + ")");
      } else {
        issues.push("curve on [" + show(lo) + ", " + show(hi) + "] draws y = " + curveDesc + ", which does not match any piece of the answer");
      }
    });
    var missing = [];
    if (sloped) {
      var all = expected.every(function (ep) { return ep.used; });
      if (!all || issues.length) { out.seen = seenBefore; }
      issues = [];
      // Only the answer's own pieces: another function drawn beside them may have its dots where it likes.
      var own = drawnEnds.filter(function (d) { return expected.some(function (ep) { return ep.lo.eq(d.lo) && ep.hi.eq(d.hi) && polyOf(ep.poly).at({ x: d.lo }).eq(d.loY) && polyOf(ep.poly).at({ x: d.hi }).eq(d.hiY); }); });
      own.forEach(function (d) { own.forEach(function (o) {
        if (d.hi.eq(o.lo) && d.hiEnd === "closed" && o.loEnd === "closed" && !d.hiY.eq(o.loY)) {
          out.doubts.push("key_figure draws two closed dots at x = " + show(d.hi) + ", so the graph has two values there, and the answer is a function. Make one of them open.");
        }
      }); });
    }
    if (missing.length) {
      issues.push("missing " + listed(missing.map(function (ep) { return "y = " + ep.desc + " on [" + show(ep.lo) + ", " + show(ep.hi) + "]"; })));
    }
    if (issues.length) {
      out.notes.push("key_figure draws a piecewise graph that disagrees with the answer: " + listed(issues) + ".");
    }
  }

  // ---- What a picture draws from an expression ----
  // A picture can draw a graph from the function itself: fn = "2 sin(x)", a relation such as "x^2 + y^2 = 9", the
  // inequalities a region is shaded for, the slopes of a field. The expression is read the way an answer is read,
  // and then worked out as a device counts: a drawing is made to a part of a pixel, so nothing here has to be
  // exact, and no answer is ever taken from it. What a keyboard writes with a word is read as the sign paper has
  // for it: sqrt(x), cbrt(x), abs(x), pi, theta and ** are √, ∛, |x|, π, θ and ^.
  function plotText(text) {
    var s = String(text).replace(/\*\*/g, "^");
    s = s.replace(/(^|[^A-Za-z\\])log(\d+)\s*\(/g, "$1log_$2(");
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
  // Delegate exact plot number, label, angle, unit-circle, and sign-chart math to the Rust engine (KitPlot).
  function callPlot(req) {
    var fn = root && root.KitPlot;
    if (typeof fn !== "function") {
      throw new Error("KitPlot is not loaded for plot math.");
    }
    var out = fn(req);
    if (!out || !out.ok) {
      throw new Error((out && out.error) || "plot math failed");
    }
    return out;
  }
  function plotNumber(value) {
    var out = callPlot({ op: "number", value: value });
    return { exact: value, at: out.at, decimal: out.decimal, pi: out.pi, label: out.label };
  }
  function plotLabel(value, decimal) {
    var req = { op: "label", value: value };
    if (decimal !== undefined) { req.decimal = Boolean(decimal); }
    return callPlot(req).label;
  }
  function plotStepLabel(base, step, n, decimal) {
    var req = { op: "step_label", base: base, step: step, n: n };
    if (decimal !== undefined) { req.decimal = Boolean(decimal); }
    return callPlot(req).label;
  }
  function plotRatioLabel(base, num, den, decimal) {
    var req = { op: "ratio_label", base: base, num: num, den: den };
    if (decimal !== undefined) { req.decimal = Boolean(decimal); }
    return callPlot(req).label;
  }
  function plotAngle(value) {
    var out = callPlot({ op: "angle", value: value });
    return { exact: out.exact_label, at: out.at, degrees: out.degrees, decimal: out.decimal, label: out.label };
  }
  function plotUnit(value) {
    var out = callPlot({ op: "unit", value: value });
    return { at: out.at, x: out.x, y: out.y, cos: out.cos, sin: out.sin, exact: out.exact, label: out.label, degrees: out.degrees };
  }
  function plotSigns(text, at, from, to) {
    var req = { op: "signs", expr: String(text), at: at || [] };
    if (from !== undefined && from !== null) { req.from = from; }
    if (to !== undefined && to !== null) { req.to = to; }
    var out = callPlot(req);
    return { letter: out.letter, signs: out.signs, trouble: out.trouble, ends: out.ends, marks: out.marks, confirmed: out.confirmed };
  }
  function plotRegionMatch(drawn, answer, plane) {
    var req = { op: "region_match", drawn: drawn, answer: answer };
    if (Array.isArray(plane) && plane.length === 2) { req.window = plane; }
    return callPlot(req);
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
      if (chart && (chart.trouble || chart.confirmed === false)) {
        var why = chart.trouble || "its zeros and domain breaks cannot be verified completely here";
        notes.push(who + " charts the sign of " + quoted(figure.sign_chart) + ", and " + why + ". A sign chart is cut at every number where the expression is zero or has no value: list them all in at.");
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
    // A region the key shades is where the answer's inequalities hold, or a single printed 2D inequality in the text.
    var regions = addedTo(sheet.shade, key.shade).filter(function (region) { return region && typeof region === "object" && Array.isArray(region.where); });
    if (regions.length === 1 && /[<>≤≥]/.test(plainMarks(stated))) {
      checkShadedRegion(regions[0], stated, key.plane, ends, false, out);
    } else if (regions.length === 1 && problem.text && typeof problem.text === "object") {
      var ineqs = [];
      Object.keys(problem.text).forEach(function (lang) {
        [].concat(problem.text[lang]).forEach(function (line) {
          try { line = fill(String(line), { given: givenIn(problem.given, lang) }); } catch (error) { line = String(line); }
          line.replace(/\\\((.*?)\\\)/g, function (all, inner) {
            var plain = plainMarks(inner).trim();
            if (/[<>≤≥]/.test(plain) && /\bx\b/.test(plain) && /\by\b/.test(plain) && ineqs.indexOf(plain) < 0) {
              ineqs.push(plain);
            }
            return all;
          });
        });
      });
      if (ineqs.length === 1) {
        checkShadedRegion(regions[0], ineqs[0], key.plane, ends, false, out);
      }
    }
  }
  function checkShadedRegion(region, stated, plane, ends, isPrompt, out) {
    var whereText = listed(region.where.map(String), "and");
    var label = isPrompt ? "The worksheet's picture shades where " : "key_figure shades where ";
    var show = isPrompt
      ? " If the picture is another region, the check reads it: figure.shade."
      : " The key's picture has to show the answer: write \"{}\" for the expression and the key draws the answer itself.";
    var exact;
    try {
      exact = plotRegionMatch(region.where.map(String), [stated], plane);
    } catch (error) {
      if (!isPrompt) { out.seen = without(out.seen, "shade", region); }
      out.notes.push(label + whereText + ", and the answer is " + stated + ": the math engine could not verify this shaded region (" +
        (error && error.message ? error.message : String(error)) + ").");
      return;
    }
    if (!isPrompt) { out.seen = without(out.seen, "shade", region); }
    var apart = null;
    if (exact && exact.supported) {
      if (exact.matches) { return; }
      if (exact.kind !== "strictness") {
        try {
          var shaded = plotHolds(region.where), asked = plotHolds(stated.split(/\s*(?:,|;|\band\b)\s*/).filter(Boolean));
          plotGrid(ends, 37, function (px, py) { if (shaded(px, py) !== asked(px, py)) { apart = [px, py]; } return apart; });
        } catch (error) { apart = null; }
      }
      var why = apart
        ? "the two differ at (" + Math.round(apart[0] * 100) / 100 + ", " + Math.round(apart[1] * 100) / 100 + ")"
        : (exact.reason || "the shaded regions differ");
      (isPrompt ? out.doubts : out.notes).push(label + whereText + ", and the answer is " + stated + ": " + why + "." + show);
      return;
    }
    try {
      var shadedU = plotHolds(region.where), askedU = plotHolds(stated.split(/\s*(?:,|;|\band\b)\s*/).filter(Boolean));
      plotGrid(ends, 37, function (px, py) { if (shadedU(px, py) !== askedU(px, py)) { apart = [px, py]; } return apart; });
    } catch (error) { apart = null; }
    if (apart) {
      (isPrompt ? out.doubts : out.notes).push(label + whereText + ", and the answer is " + stated + ": the two differ at (" +
        Math.round(apart[0] * 100) / 100 + ", " + Math.round(apart[1] * 100) / 100 + ")." + show);
      return;
    }
    out.doubts.push(label + whereText + ", and the answer is " + stated + ": the kit cannot verify this shaded region completely by sampling." +
      (isPrompt
        ? show
        : " Write \"{}\" for the expression so the key draws the answer itself, or check the boundary and shading by hand."));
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
      // On the key, substitute "{}" in curve fn/relation before plotNotes reads the curve.
      if (pair[0] === "key_figure" && Array.isArray(figure.curves) && typeof problem.answer === "string") {
        figure = Object.assign({}, figure, { curves: figure.curves.map(function (curve) {
          if (!curve || typeof curve !== "object") { return curve; }
          var copy = curve;
          ["fn", "relation"].forEach(function (field) {
            if (typeof curve[field] === "string" && curve[field].indexOf("{}") >= 0) {
              if (copy === curve) { copy = Object.assign({}, curve); }
              copy[field] = curve[field].split("{}").join(problem.answer);
            }
          });
          return copy;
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
            var addedGraph = false;
            [[pair[0], pair[1]], [pair[1], pair[0]]].forEach(function (two) {
              if (!GRAPHED.test(two[0])) { return; }
              var poly = polyOfSide(two[1]);
              if (poly && poly.letters().join("") === "x") {
                out.graphs.push({ poly: poly, gap: P("y").sub(poly), plot: plotStated(inner.trim()), written: inner.trim() });
                addedGraph = true;
                return;
              }
              var pPlot = plotStated(inner.trim());
              if (pPlot) {
                out.graphs.push({ poly: null, gap: null, plot: pPlot, written: inner.trim() });
                addedGraph = true;
              }
            });
            if (!addedGraph) {
              var relEq = equationOfText(inner.trim());
              if (relEq && (relEq.gap ? (relEq.gap.letters().indexOf("x") >= 0 && relEq.gap.letters().indexOf("y") >= 0) :
                (/\bx\b/.test(inner) && /\by\b/.test(inner)))) {
                out.graphs.push({ poly: null, gap: relEq.gap, plot: relEq.plot, written: inner.trim() });
              }
            }
          }
          return all;
        });
      });
    });
    return out;
  }
  // The graphs a picture draws on a plane, its curves and its lines, that are none of the graphs given, each as what
  // y is: a curve from its numbers, a line through two points, a curve drawn from its function, and a relation, set
  // beside the graphs exactly where possible and across the plane window otherwise.
  function graphsApart(picture, graphs, values, unverifiedOut) {
    var out = [], drawn = [];
    var ends = [[-6, 6], [-8, 8]];
    if (Array.isArray(picture && picture.plane)) {
      try { ends = picture.plane.map(function (span) { return [plotNumber(span[0]).at, plotNumber(span[1]).at]; }); } catch (error) { /* default window */ }
    }
    var targets = graphs.map(function (other) {
      return { gap: other.gap || (other.poly ? P("y").sub(other.poly) : null), plot: other.plot || plotStated(other.written), said: other.written };
    });
    var items = [];
    (Array.isArray(picture.lines) ? picture.lines : []).forEach(function (line) {
      if (Array.isArray(line) && lineThrough(line)) { items.push({ kind: "line", raw: line }); }
    });
    (Array.isArray(picture.curves) ? picture.curves : []).forEach(function (curve) {
      if (!curve || typeof curve !== "object") { return; }
      if (Array.isArray(curve.poly)) { items.push({ kind: "poly", raw: curve }); }
      else if (curve.fn !== undefined) { items.push({ kind: "fn", raw: curve }); }
      else if (curve.relation !== undefined) { items.push({ kind: "relation", raw: curve }); }
    });
    items.forEach(function (item) {
      var unverifiedDoubt = null, matchedExact = false;
      targets.forEach(function (target) {
        if (matchedExact) { return; }
        var r = checkGraphItem(item, target, ends, values, target.said);
        if (r.status === "match" || r.status === "unreadable") {
          matchedExact = true;
          unverifiedDoubt = null;
        } else if (r.status === "unverified" && unverifiedOut && !unverifiedDoubt) {
          unverifiedDoubt = r.doubt || null;
        }
      });
      if (matchedExact) { return; }
      if (unverifiedDoubt) {
        unverifiedOut.push(unverifiedDoubt);
        return;
      }
      var matched = false;
      if (!matched) {
        var lbl = item.kind === "fn" ? String(item.raw.fn).replace(PLOT_LEAD.x, "").trim() :
          item.kind === "relation" ? String(item.raw.relation).trim() :
          item.kind === "poly" ? (function () { var c = drawnCurve(item.raw.poly); return c ? plainMath(polyOf(c).tex()) : "a curve"; })() :
          (function () {
            var le = lineThrough(item.raw);
            if (!le || le.from[0].eq(le.to[0])) { return "a line"; }
            var sl = le.to[1].sub(le.from[1]).div(le.to[0].sub(le.from[0]));
            return plainMath(polyOf(P("x").mul(sl).add(le.from[1].sub(sl.mul(le.from[0])))).tex());
          })();
        out.push(lbl);
      }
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
    var unverifiedDoubts = [];
    var mismatchDoubts = graphsApart({ plane: key.plane, lines: added.lines, curves: added.curves }, graphs, values, unverifiedDoubts).map(function (drawn) {
      return "The key draws y = " + drawn + ", and the problem's words print " + plainMath(graphs[0].written) + (graphs.length > 1 ? " and other graphs, none of them that one" : "") +
        ". If the key shows that graph, draw the one the words print. If it shows another, print it where the key's words say what it is, in the solution or in look_for: " +
        "\\(y = " + drawn + "\\).";
    });
    return unverifiedDoubts.concat(mismatchDoubts);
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
  function setContents(text) {
    // plainMarks removes dollar signs as TeX delimiters. Here they identify the currency.
    var source = String(text).replace(/\\(?:left|right)(?=\\?[{}])/g, "").replace(/\\([{}])/g, "$1");
    var inner = unwrapped(source, "{}⦃⦄", true);
    return inner === null ? String(text) : inner;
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
    PACK_RULES: PackRules, LEVELS: LEVELS, SHOW_AS: SHOW_AS,
    F: F, P: P, root: rootOf, PI: PI, parseAnswer: parseAnswer, formOf: formOf, show: show, tex: tex, readNumber: readNumber, readCoded: readCoded, readItems: readItems, showItem: showItem, plainPack: plainPack, toPlain: toPlain, marksIn: marksIn, localMarks: localMarks, labelMath: labelMath,
    plainMath: plainMath, segments: segments, fill: fill, fillFigure: fillFigure,
    geometry: geometryOf, tiles: tilesOf, gantt: ganttOf,
    diagram: { network: networkOf, venn: vennOf, tree: treeOf, factorTree: factorTreeOf, mapping: mappingOf, machine: machineOf,
      circuit: circuitOf, bricks: bricks, algebraTiles: algebraTilesOf, areaModel: areaModelOf, shapeLines: shapeLines, patternMarks: patternMarks },
    plot: { fn: plotOf, LEAD: PLOT_LEAD, notes: plotNotes, closed: plotClosed, sides: plotSides, number: plotNumber, label: plotLabel, stepLabel: plotStepLabel, ratioLabel: plotRatioLabel, angle: plotAngle, unit: plotUnit, signs: plotSigns },
    texWrong: texWrong, drawnChecks: drawnChecks, withDrawn: withDrawn, texDefined: texDefined,
    PART_LETTERS: PART_LETTERS, CHOICE_LETTERS: CHOICE_LETTERS, givenIn: givenIn, trapsOf: trapsOf, inLanguage: inLanguage, partOf: partOf,
    itemsStated: itemsStated, acceptedRange: acceptedRange, choicesOf: choicesOf, chosenLetters: chosenLetters
  };
});

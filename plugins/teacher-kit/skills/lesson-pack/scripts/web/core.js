// Exact fractions, numbers with a root or π in them, polynomials, how answers are shown, and the answer checks.
// It runs in the page (as window.KitCore) and under Node (require). It has no dependencies.
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) { module.exports = api; }
  root.KitCore = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var LEVELS = ["practice", "stretch", "challenge"];
  var SHOW_AS = ["integer", "fraction", "mixed", "decimal", "money", "percent", "text", "math"];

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
      if (!Number.isInteger(x)) { throw new Error(x + " is not a whole number. Use F(top, bottom) for a fraction."); }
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
  // A fraction that meets a number with a root in it, or a polynomial, becomes one of those, and the work goes on there.
  function wider(o) { return o instanceof Surd || o instanceof Poly; }
  function widened(self, o) { return o instanceof Surd ? new Surd(self, F(0), o.unit) : polyOf(self); }
  F.prototype.add = function (o) { if (wider(o)) { return widened(this, o).add(o); } o = f(o); return F(this.n * o.d + o.n * this.d, this.d * o.d); };
  F.prototype.sub = function (o) { if (wider(o)) { return widened(this, o).sub(o); } o = f(o); return F(this.n * o.d - o.n * this.d, this.d * o.d); };
  F.prototype.mul = function (o) { if (wider(o)) { return widened(this, o).mul(o); } o = f(o); return F(this.n * o.n, this.d * o.d); };
  F.prototype.div = function (o) {
    if (o instanceof Surd) { return widened(this, o).div(o); }
    o = f(o);
    if (o.n === 0n) { throw new Error("divides by zero"); }
    return F(this.n * o.d, this.d * o.n);
  };
  F.prototype.neg = function () { return F(-this.n, this.d); };
  F.prototype.cmp = function (o) {
    if (o instanceof Surd) { return -o.cmp(this); }
    o = f(o);
    var l = this.n * o.d, r = o.n * this.d;
    return l < r ? -1 : l > r ? 1 : 0;
  };
  F.prototype.eq = function (o) { return this.cmp(o) === 0; };
  F.prototype.lt = function (o) { return this.cmp(o) < 0; };
  F.prototype.gt = function (o) { return this.cmp(o) > 0; };
  F.prototype.le = function (o) { return this.cmp(o) <= 0; };
  F.prototype.ge = function (o) { return this.cmp(o) >= 0; };
  F.prototype.isWhole = function () { return this.d === 1n; };
  F.prototype.toString = function () { return this.d === 1n ? String(this.n) : this.n + "/" + this.d; };
  F.prototype.toNumber = function () { return Number(this.n) / Number(this.d); };

  // The whole number that gives n when it is raised to that power, or null when no whole number does.
  function wholeRoot(n, power) {
    if (n < 0n) {
      if (power % 2n === 0n) { return null; }
      var under = wholeRoot(-n, power);
      return under === null ? null : -under;
    }
    if (n < 2n) { return n; }
    var low = 1n, high = 1n << (BigInt(n.toString(2).length) / power + 1n);
    while (low < high) {
      var middle = (low + high + 1n) / 2n;
      if (middle ** power <= n) { low = middle; } else { high = middle - 1n; }
    }
    return low ** power === n ? low : null;
  }
  // F(2, 3).pow(2) is 4/9, F(2).pow(-3) is 1/8 and F(8).pow(F(2, 3)) is 4. A power that is not a fraction is refused.
  var POWER_MOST = 200000n;   // how long a result may be, in binary digits
  F.prototype.pow = function (power) {
    var e = f(power), up = e.n < 0n ? -e.n : e.n, top = this.n, bottom = this.d;
    if (this.n === 0n && e.n <= 0n) { throw new Error(e.n === 0n ? "0 to the power 0 has no value." : "divides by zero"); }
    if (e.d !== 1n) {
      if (this.n < 0n && e.d % 2n === 0n) { throw new Error(this + " to the power " + e + " is not a real number."); }
      top = wholeRoot(top, e.d);
      bottom = wholeRoot(bottom, e.d);
      if (top === null || bottom === null) {
        throw new Error(this + " to the power " + e + " is not a fraction. A square root stays exact as root(" + this +
          "). For a decimal, work it with Math.pow and round it: rounded(value, 0.01).");
      }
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
  // root(12) is 2√3 and PI is π. They add, subtract, multiply and divide like fractions and stay exact, and each
  // writes itself one way only, so an answer left as √12 does not match.
  function Surd(a, b, unit) { this.a = a; this.b = b; this.unit = unit; }   // unit: the whole number under the root, or "pi"
  function surd(a, b, unit) { return b.n === 0n ? a : new Surd(a, b, unit); }   // nothing left of the root: a plain fraction
  function parts(x) { return x instanceof Surd ? x : { a: f(x), b: F(0), unit: null }; }
  function unitName(unit) { return unit === "pi" ? "π" : "√" + unit; }
  function sharedUnit(x, y, doing) {
    if (x.unit !== null && y.unit !== null && x.unit !== y.unit) {
      throw new Error("Cannot " + doing + " " + unitName(x.unit) + " and " + unitName(y.unit) + " and stay exact: a check keeps one root, or π, at a time.");
    }
    return x.unit === null ? y.unit : x.unit;
  }
  function signOf(x) { return x.n < 0n ? -1 : x.n > 0n ? 1 : 0; }

  // The square root of a whole number or a fraction, with every square taken out in front: root(12) is 2√3,
  // root(49) is 7 and root(F(1, 2)) is √2 over 2.
  function rootOf(x) {
    x = f(x);
    if (x.n < 0n) { throw new Error("The square root of " + x + " is not a real number."); }
    // √(top/bottom) = √(top × bottom) / bottom.
    var inside = x.n * x.d, front = 1n;
    if (inside > 1000000000000n) { throw new Error("The square root of " + x + " is too large to simplify here."); }
    for (var i = 2n; i * i <= inside; i++) {
      while (inside % (i * i) === 0n) { inside /= i * i; front *= i; }
    }
    return inside <= 1n ? F(inside * front, x.d) : new Surd(F(0), F(front, x.d), inside);
  }

  Surd.prototype.add = function (o) { o = parts(o); return surd(this.a.add(o.a), this.b.add(o.b), sharedUnit(this, o, "add")); };
  Surd.prototype.sub = function (o) { o = parts(o); return surd(this.a.sub(o.a), this.b.sub(o.b), sharedUnit(this, o, "subtract")); };
  Surd.prototype.neg = function () { return new Surd(this.a.neg(), this.b.neg(), this.unit); };
  Surd.prototype.mul = function (o) {
    o = parts(o);
    // Two different roots with nothing beside them multiply into one: √2 × √3 = √6.
    if (o.unit !== null && o.unit !== this.unit && o.unit !== "pi" && this.unit !== "pi" && this.a.n === 0n && o.a.n === 0n) {
      return rootOf(F(this.unit * o.unit)).mul(this.b.mul(o.b));
    }
    var unit = sharedUnit(this, o, "multiply"), both = this.b.mul(o.b);
    if (unit === "pi" && both.n !== 0n) { throw new Error("Cannot multiply π by π and stay exact."); }
    var squared = both.n === 0n ? F(0) : both.mul(F(unit));
    return surd(this.a.mul(o.a).add(squared), this.a.mul(o.b).add(this.b.mul(o.a)), unit);
  };
  Surd.prototype.div = function (o) {
    o = parts(o);
    if (o.unit === null) { return new Surd(this.a.div(o.a), this.b.div(o.a), this.unit); }
    if (o.unit === "pi" || this.unit === "pi") {
      if (o.unit === this.unit && o.a.n === 0n && this.a.n === 0n) { return this.b.div(o.b); }
      throw new Error("Cannot divide by a number with π in it and stay exact.");
    }
    // 1 / (c + d√n) = (c − d√n) / (c² − d²n).
    var bottom = o.a.mul(o.a).sub(o.b.mul(o.b).mul(F(o.unit)));
    return this.mul(new Surd(o.a, o.b.neg(), o.unit)).div(bottom);
  };
  // Whether it is above zero, below it or zero: 1, -1 or 0.
  Surd.prototype.sign = function () {
    var a = this.a, b = this.b, sa = signOf(a), sb = signOf(b);
    if (sa === 0 || sa === sb) { return sb; }
    if (sb === 0) { return sa; }
    if (this.unit === "pi") {
      var low = signOf(a.add(b.mul(F(314159265, 100000000)))), high = signOf(a.add(b.mul(F(314159266, 100000000))));
      if (low !== high) { throw new Error("Too close to tell which side of zero " + this + " is on."); }
      return low;
    }
    // One part is above zero and one below: the part with the larger square wins.
    return a.mul(a).gt(b.mul(b).mul(F(this.unit))) ? sa : sb;
  };
  Surd.prototype.cmp = function (o) { var gap = this.sub(o); return gap instanceof Surd ? gap.sign() : signOf(gap); };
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

  /* ---------- polynomials ---------- */

  // A polynomial with exact coefficients, in one letter or several. P("x") is the letter x, P(5) is the number 5, and
  // P(1, -5, 6) is x² − 5x + 6: its coefficients from the highest power down. It adds, subtracts and multiplies, and
  // writes itself one way only, like terms combined and the highest power first. So "simplify" and "expand" have
  // one answer, and an answer left as 2x + 6 + 4x does not match.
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
      if (total.n === 0n) { delete terms[key]; } else { terms[key] = [total, powers]; }
    });
    return new Poly(terms);
  }
  function polyOf(x) {
    if (x instanceof Surd) { throw new Error("An expression with a letter takes whole numbers and fractions beside it, not a root or π."); }
    return x instanceof Poly ? x : polyFrom([[f(x), {}]]);
  }
  function P(first) {
    var given = Array.prototype.slice.call(arguments);
    if (given.length === 1 && first instanceof Poly) { return first; }
    if (given.length === 1 && typeof first === "string" && /^[A-Za-z]$/.test(first)) {
      var powers = {};
      powers[first] = 1;
      return polyFrom([[F(1), powers]]);
    }
    if (!given.length) { throw new Error('P takes a letter, as P("x"), or coefficients from the highest power down, as P(1, -5, 6).'); }
    if (given.length === 1 && typeof first === "string" && /^[A-Za-z]{2,}$/.test(first.trim())) {
      throw new Error('P takes one letter at a time: P("x").mul(P("y")) is xy.');
    }
    return polyFrom(given.map(function (coefficient, i) {
      var power = given.length - 1 - i;
      return [f(coefficient), power ? { x: power } : {}];
    }));
  }
  function termsOf(p) { return Object.keys(p.terms).map(function (key) { return p.terms[key]; }); }
  function degreeOf(term) { return Object.keys(term[1]).reduce(function (total, letter) { return total + term[1][letter]; }, 0); }
  Poly.prototype.add = function (o) { return polyFrom(termsOf(this).concat(termsOf(polyOf(o)))); };
  Poly.prototype.neg = function () { return polyFrom(termsOf(this).map(function (term) { return [term[0].neg(), term[1]]; })); };
  Poly.prototype.sub = function (o) { return this.add(polyOf(o).neg()); };
  Poly.prototype.mul = function (o) {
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
  // By a number only: what is left when one expression is divided by another is not always an expression.
  Poly.prototype.div = function (o) {
    if (o instanceof Poly && o.letters().length) { throw new Error("div takes a number. To take a factor out, use factored()."); }
    var by = o instanceof Poly ? o.coef(0) : f(o);
    if (by.n === 0n) { throw new Error("divides by zero"); }
    return this.mul(F(by.d, by.n));
  };
  Poly.prototype.pow = function (power) {
    if (!Number.isInteger(power) || power < 0 || power > 20) { throw new Error("pow takes a whole number from 0 to 20."); }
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
  // Its value: .at(3) for a polynomial in one letter, .at({ a: 2, b: 5 }) for one in several.
  Poly.prototype.at = function (values) {
    var letters = this.letters();
    if (typeof values !== "object" || values === null || values instanceof F || values instanceof Surd) {
      if (letters.length > 1) {
        throw new Error("This has the letters " + letters.join(" and ") + ": give each a value, as .at({ " + letters[0] + ": 2, " + letters[1] + ": 5 }).");
      }
      var one = {};
      if (letters.length) { one[letters[0]] = values; }
      values = one;
    }
    var total = F(0);
    termsOf(this).forEach(function (term) {
      var value = term[0];
      Object.keys(term[1]).forEach(function (letter) {
        if (values[letter] === undefined) { throw new Error("No value was given for " + letter + "."); }
        for (var i = 0; i < term[1][letter]; i++) { value = value.mul(values[letter]); }
      });
      total = total.add(value);
    });
    return total;
  };
  // The coefficients of a polynomial in one letter, from the plain number up.
  function coefficients(p, doing) {
    var letters = p.letters(), out = [];
    if (letters.length > 1) { throw new Error("Cannot " + doing + " a polynomial in " + letters.join(" and ") + ": that takes one letter."); }
    termsOf(p).forEach(function (term) { out[letters.length ? term[1][letters[0]] || 0 : 0] = term[0]; });
    for (var i = 0; i < out.length; i++) { out[i] = out[i] || F(0); }
    return out;
  }
  Poly.prototype.coef = function (power) { return coefficients(this, "read a coefficient of")[power] || F(0); };
  function powerTex(letter, power) { return power === 1 ? letter : letter + "^" + (power < 10 ? power : "{" + power + "}"); }
  function sizeTex(value) {   // without its sign
    var top = value.n < 0n ? -value.n : value.n;
    return value.d === 1n ? String(top) : "\\frac{" + top + "}{" + value.d + "}";
  }
  // As LaTeX, one way only: the term of highest degree first, letters in order within it. x^2 - 5x + 6, 2a + 2b.
  Poly.prototype.tex = function () {
    var terms = termsOf(this), letters = this.letters();
    if (!terms.length) { return "0"; }
    terms.sort(function (a, b) {
      if (degreeOf(a) !== degreeOf(b)) { return degreeOf(b) - degreeOf(a); }
      for (var i = 0; i < letters.length; i++) {
        var gap = (b[1][letters[i]] || 0) - (a[1][letters[i]] || 0);
        if (gap) { return gap; }
      }
      return 0;
    });
    return terms.map(function (term, i) {
      var word = Object.keys(term[1]).sort().map(function (letter) { return powerTex(letter, term[1][letter]); }).join("");
      var size = sizeTex(term[0]), below = term[0].n < 0n;
      return (i ? (below ? " - " : " + ") : (below ? "-" : "")) + (word ? (size === "1" ? "" : size) + word : size);
    }).join("");
  };
  Poly.prototype.toString = Poly.prototype.tex;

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

  // A polynomial in one letter factored completely over the whole numbers, written one way only: a number in front,
  // the letter itself, then each factor with its root from least to greatest, then what cannot be factored.
  // P(2, 0, -8).factored() is 2(x + 2)(x - 2), so an answer left as 2(x^2 - 4) does not match.
  function Factored(front, factors, letter) { this.front = front; this.factors = factors; this.letter = letter; }   // factors: [[whole coefficients, power]]
  Poly.prototype.factored = function () {
    var prim = primitive(this, "factor"), pieces = split(prim.whole), factors = [];
    if (pieces.letter) { factors.push([[0n, 1n], pieces.letter]); }
    pieces.linear.sort(function (a, b) { return F(a[0], a[1]).cmp(F(b[0], b[1])); });
    pieces.linear.forEach(function (found) {
      var last = factors[factors.length - 1];
      if (last && last[0].length === 2 && last[0][0] === -found[0] && last[0][1] === found[1]) { last[1] += 1; } else { factors.push([[-found[0], found[1]], 1]); }
    });
    // With no root that is a fraction, what is left cannot be factored if its degree is 2 or 3. Past that it might be.
    if (pieces.left.length > 4) {
      throw new Error("Cannot be sure this is factored completely: what is left has degree " + (pieces.left.length - 1) + " and no root that is a fraction.");
    }
    if (pieces.left.length > 1) { factors.push([pieces.left, 1]); }
    return new Factored(pieces.left.length === 1 ? prim.front.mul(F(pieces.left[0])) : prim.front, factors, prim.letter);
  };
  Factored.prototype.tex = function () {
    var letter = this.letter, front = this.front, nothing = front.d === 1n && front.n === 1n;
    var alone = nothing && this.factors.length === 1 && this.factors[0][1] === 1;   // one factor and nothing in front: no brackets
    var body = this.factors.map(function (factor) {
      var inside = polyFrom(factor[0].map(function (c, power) { var powers = {}; powers[letter] = power; return [F(c), powers]; })).tex();
      var bare = alone || (factor[0].length === 2 && factor[0][0] === 0n && factor[0][1] === 1n);   // the letter itself
      return (bare ? inside : "(" + inside + ")") + (factor[1] > 1 ? "^" + (factor[1] < 10 ? factor[1] : "{" + factor[1] + "}") : "");
    }).join("");
    var one = front.d === 1n && absolute(front.n) === 1n;
    return (front.n < 0n ? "-" : "") + (one && body ? "" : sizeTex(front)) + body;
  };
  Factored.prototype.toString = Factored.prototype.tex;

  // Where a polynomial in one letter is zero, exactly, from least to greatest: fractions, and for a quadratic that
  // does not factor, numbers with a root in them. None when it never is.
  Poly.prototype.roots = function () {
    var prim = primitive(this, "find the roots of"), pieces = split(prim.whole), found = [];
    if (prim.whole.length === 1) { throw new Error("A number alone has no roots to find."); }
    if (pieces.letter) { found.push(F(0)); }
    pieces.linear.forEach(function (pair) {
      var value = F(pair[0], pair[1]);
      if (!found.some(function (other) { return other.eq(value); })) { found.push(value); }
    });
    var left = pieces.left;
    if (left.length > 3) {
      throw new Error("Cannot find these roots exactly: what is left has degree " + (left.length - 1) + " and no root that is a fraction.");
    }
    if (left.length === 3) {
      var inside = left[1] * left[1] - 4n * left[2] * left[0];
      if (inside > 0n) {
        var root = rootOf(F(inside)), middle = F(-left[1]), twice = F(2n * left[2]);
        found.push(middle.sub(root).div(twice), middle.add(root).div(twice));
      }
    }
    return found.sort(function (a, b) { return a.cmp(b); });
  };

  // Several answers at once, such as the two roots of a quadratic. A check gives them as a list, [2, 3], and the
  // order they are stated in does not matter.
  function List(items) { this.items = items; }
  List.prototype.tex = function () { return this.items.map(function (item) { return tex(item); }).join(", "); };
  List.prototype.toString = function () { return this.items.map(String).join(", "); };

  // Whether a value is written as math: it has a letter, a root or π in it.
  function isMath(value) {
    return value instanceof Surd || value instanceof Poly || value instanceof Factored ||
      (value instanceof List && value.items.some(isMath));
  }

  /* ---------- reading a stated answer ---------- */

  // A number the way a person writes it: 3/4, 1 2/5, 0.75 or .75, 34,206 with its commas, −4 with a true minus sign,
  // $13.21 and 40%. Its form is read with it: the key prints an answer in the form the pack states it in, unless
  // the problem's show_as says another. Null for anything that is not a number: words, math, a list.
  var MIXED = /^(\d+) (\d+)\/(\d+)$/, FRACTION = /^(\d+)\/(\d+)$/;
  var DECIMAL = /^(\d{1,3}(?:,\d{3})+|\d+)?(?:\.(\d+))?$/;   // a whole number or a decimal, with commas or without
  function readNumber(text) {
    text = String(text).trim();
    var m = /^([-−]?)(\$?)(.*?)(\s?%)?$/.exec(text), body = m[3], marked = m[2] || m[4], part, value, form;
    if (m[2] && m[4]) { return null; }
    if (!marked && (part = MIXED.exec(body))) {
      if (/^0+$/.test(part[3])) { throw new Error("The answer " + text + " divides by zero."); }
      value = F(part[1]).add(F(part[2], part[3])); form = "mixed";
    } else if (!marked && (part = FRACTION.exec(body))) {
      if (/^0+$/.test(part[2])) { throw new Error("The answer " + text + " divides by zero."); }
      value = F(part[1], part[2]); form = "fraction";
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
  function formOf(problem) {
    if (problem.show_as !== undefined && problem.show_as !== null) { return problem.show_as; }
    try { return (readNumber(problem.answer) || {}).form; } catch (error) { return undefined; }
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
      if (places > 12) { throw new Error(value + " has no exact decimal form."); }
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
    // Math writes itself one way only, as LaTeX, and so does a list of answers.
    if (isMath(value) || value instanceof List) { return String(value); }
    var sign = value.n < 0n ? "-" : "", top = value.n < 0n ? -value.n : value.n, bottom = value.d;
    if (form === "decimal") { return decimalText(value); }
    if (form === "percent") { return decimalText(value.mul(100)) + "%"; }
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
    if (typeof value === "string") { return form === "math" ? value : "\\text{" + escapeTex(value) + "}"; }
    if (isMath(value) || value instanceof List) { return value.tex(); }
    var shown = show(value, form);
    var m = /^(-?)(?:(\d+) )?(\d+)\/(\d+)$/.exec(shown);
    if (m) { return m[1] + (m[2] || "") + "\\frac{" + m[3] + "}{" + m[4] + "}"; }
    return mathMarks(shown);
  }
  // A number's own marks as LaTeX takes them: \$ and \%, and a comma that leaves no gap after it.
  function mathMarks(text) { return String(text).replace(/\$/g, "\\$").replace(/%/g, "\\%").replace(/(\d),(?=\d{3})/g, "$1{,}"); }

  /* ---------- text with math in it ---------- */

  // Plain fractions such as 3/5 or 1 2/5 become LaTeX. Dates such as 3/14/2016 stay as they are.
  var PLAIN_FRACTION = /(^|[^\d\/.])(?:(\d+) )?(\d+)\/(\d+)(?![\d\/])/g;

  function splitPlain(text, out) {
    var last = 0, m;
    PLAIN_FRACTION.lastIndex = 0;
    while ((m = PLAIN_FRACTION.exec(text)) !== null) {
      var start = m.index + m[1].length;
      if (start > last) { out.push({ text: text.slice(last, start) }); }
      out.push({ tex: (m[2] || "") + "\\frac{" + m[3] + "}{" + m[4] + "}" });
      last = PLAIN_FRACTION.lastIndex;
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
    if (typeof raw === "number") { return inMath ? tex(F(raw)) : show(F(raw)); }
    raw = String(raw).trim();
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
  function fill(text, values) {
    values = values || {};
    var out = "", rest = String(text), inMath = false;
    // In math a value is one group where LaTeX reads the next group, as in \sqrt{kept.total}, x^{given.power} and
    // \frac{given.top}{given.bottom}. Anywhere else it is written as it is.
    // After a sign such as \times nothing is read, so the value is written as it is there too.
    function inMathAt(piece, before) {
      var m = /(?:\\([A-Za-z]+)|[\^_}])\s*$/.exec(before);
      return m && SIGNS.indexOf(m[1]) < 0 ? "{" + piece + "}" : piece;
    }
    function put(part) {
      return part.replace(PLACE, function (all, kind, name, at) {
        var before = part.slice(0, at);
        if (kind === "given") {
          if (!has(values.given, name)) { return all; }
          return inMath ? inMathAt(givenPiece(values.given[name], true), before) : givenPiece(values.given[name], false);
        }
        if (!has(values.kept, name)) { return all; }
        var value = values.kept[name];
        return inMath ? inMathAt(value.tex, before) : value.math ? "\\(" + value.tex + "\\)" : value.text;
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
    list.forEach(function (x) { total = total.add(x instanceof F ? x : F(x)); });
    return total.isWhole() && list.every(function (x) { return typeof x === "number"; }) ? Number(total.n) : total;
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
  // A number with a root or π in it lies within half a step of one multiple only, and the exact number says which.
  function roundedSurd(value, step) {
    var near = value.a.toNumber() + value.b.toNumber() * (value.unit === "pi" ? Math.PI : Math.sqrt(Number(value.unit)));
    var count = BigInt(Math.round(near / step.toNumber())), half = step.div(2);
    for (var tries = 0; tries < 4; tries++) {
      var at = F(count).mul(step);
      if (value.cmp(at.sub(half)) < 0) { count -= 1n; } else if (value.cmp(at.add(half)) > 0) { count += 1n; } else { return at; }
    }
    throw new Error("Could not round " + value + ".");
  }
  // rounded(Math.log10(6), 0.001) is 0.778 and rounded(F(7, 2)) is 4: the multiple of what it rounds to that is
  // nearest the value, as an exact number, a half going away from zero. A fraction, a root and π round exactly.
  // A decimal the computer worked out carries a small error, so one too near a half to call is refused.
  function rounded(value, to) {
    var step = stepOf(to);
    if (value instanceof Surd) { return roundedSurd(value, step); }
    if (typeof value === "number" && !isFinite(value)) { throw new Error("There is nothing to round: the work came to " + value + "."); }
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
      F: F, range: range, sum: sum, P: P, root: rootOf, PI: PI, log: logOf, rounded: rounded,
      figure: figure === undefined ? null : figure, given: given === undefined || given === null ? null : Object.freeze(given),
      keep: function (name, value, form) {
        if (typeof name !== "string" || !NAME.test(name)) { throw new Error('keep takes a name in small letters and a value, as keep("groups", 3).'); }
        var judged = judge(value);
        if (judged.error) { throw new Error('keep("' + name + '", ...): ' + judged.error); }
        if (judged.value instanceof List) { throw new Error('keep("' + name + '", ...) takes one value, not a list.'); }
        var entry = { text: show(judged.value, form), tex: tex(judged.value, form), math: isMath(judged.value) };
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
      return { error: (error && error.message) || String(error) };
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
    if (value instanceof Surd || value instanceof Factored || value instanceof List) { return { value: value }; }
    return { error: "The answer must be a number or text." };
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
      if (c === '"' || c === "'" || c === "`") {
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
        out.push({ number: code.slice(i, j) });
        i = code[j] === "n" ? j + 1 : j;   // 12n is a number too
        continue;
      }
      out.push({ mark: c });
      i++;
    }
    return out;
  }

  // A check has to work the answer out. One that only writes a number or a word down is refused, however it is
  // dressed: behind a comment, in brackets, or handed from one name to another.
  // Something is worked out when the code has an operation in it, reads a part of something (figure.objects), or
  // calls anything other than the names that only wrap what was written.
  var WRAPS = ["F", "P", "known", "Number", "String", "BigInt"];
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
  function zeros(count) { var out = ""; while (out.length < count) { out += "0"; } return out; }
  // A stated number, and what is given with it: the digits of 46 and what each stands for, 40 and 6; and for a
  // decimal such as 0.75, its 75.
  function state(set, token) {
    var cut = token.split("."), whole = cut[0], after = cut[1] || "", i;
    set[plain(token)] = true;
    if (after) { set[plain(whole)] = true; set[plain(after)] = true; set[plain(whole + after)] = true; }
    for (i = 0; i < whole.length; i++) { set[whole[i]] = true; set[plain(whole[i] + zeros(whole.length - 1 - i))] = true; }
    for (i = 0; i < after.length; i++) { set[after[i]] = true; }
  }
  // The numbers written in some text: 34,206 is one number, and .75 is 0.75.
  function numbersIn(text) {
    return (String(text).replace(/(\d),(?=\d{3}(?!\d))/g, "$1").match(/\d+(?:\.\d+)?|\.\d+/g) || [])
      .map(function (token) { return token[0] === "." ? "0" + token : token; });
  }
  function readsAsNumber(text) { try { return readNumber(text) !== null; } catch (error) { return false; } }
  function stateAll(set, text) { numbersIn(text).forEach(function (token) { state(set, token); }); }
  // Numbers written as words, in the two languages the kit ships: "Four of the ten strips" states 4 and 10.
  var SAID = {
    en: { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
      thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40,
      fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100, thousand: 1000, half: 2, halves: 2, twice: 2, double: 2,
      pair: 2, triple: 3, dozen: 12, first: 1, second: 2, third: 3, thirds: 3, fourth: 4, fourths: 4, quarter: 4, quarters: 4, fifth: 5,
      fifths: 5, sixth: 6, sixths: 6, seventh: 7, sevenths: 7, eighth: 8, eighths: 8, ninth: 9, ninths: 9, tenth: 10, tenths: 10 },
    es: { cero: 0, un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11,
      doce: 12, trece: 13, catorce: 14, quince: 15, "dieciséis": 16, diecisiete: 17, dieciocho: 18, diecinueve: 19, veinte: 20,
      treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90, cien: 100, ciento: 100, mil: 1000,
      mitad: 2, medio: 2, media: 2, doble: 2, par: 2, triple: 3, docena: 12, primero: 1, primer: 1, primera: 1, segundo: 2, segunda: 2,
      tercero: 3, tercer: 3, tercera: 3, tercio: 3, tercios: 3, cuarto: 4, cuartos: 4, quinto: 5, quintos: 5, sexto: 6, sextos: 6,
      "séptimo": 7, "séptimos": 7, octavo: 8, octavos: 8, noveno: 9, novenos: 9, "décimo": 10, "décimos": 10 }
  };
  function stateWords(set, text, language) {
    var said = SAID[language];
    if (!said) { return; }
    var words = String(text).toLowerCase().split(/[^a-záéíóúñü]+/);
    words.forEach(function (word, i) {
      if (!has(said, word)) { return; }
      state(set, String(said[word]));
      // "twenty-five" and "treinta y cinco": the tens and the ones together.
      var next = words[i + 1] === "y" ? words[i + 2] : words[i + 1];
      if (said[word] >= 20 && said[word] < 100 && has(said, next) && said[next] < 10) { state(set, String(said[word] + said[next])); }
    });
  }
  // Every number a problem states: in its text, in a solution it shows on the sheet, in its picture and in its given.
  function statedIn(problem) {
    var set = {};
    ["text"].concat(problem.example ? [] : ["steps"]).forEach(function (field) {
      var table = problem[field];
      if (!table || typeof table !== "object") { return; }
      Object.keys(table).forEach(function (language) {
        [].concat(table[language]).forEach(function (line) { stateAll(set, line); stateWords(set, line, language); });
      });
    });
    if (problem.figure) { stateAll(set, JSON.stringify(problem.figure)); }
    Object.keys(problem.given || {}).forEach(function (name) { stateAll(set, problem.given[name]); });
    return set;
  }
  // The numbers a check writes that its problem does not state. 0, 1, 2 and the powers of ten, 1000 as much as 0.01,
  // belong to counting itself.
  // A place in a list, as in row[3], is not a number of the problem, and neither is one the check marks with known().
  var WRITTEN_NUMBER = /^-?(\d+|\d+\/\d+|\d+ \d+\/\d+|\d+\.\d+)$/;
  function unstated(code, stated) {
    var all = piecesOf(code), out = [];
    function weigh(token) {
      var number = plain(token);
      if (!stated[number] && !/^(0|1|2|10+|0\.0*1)$/.test(number) && out.indexOf(number) < 0) { out.push(number); }
    }
    all.forEach(function (piece, i) {
      var before = all[i - 1] || {}, after = all[i + 1] || {}, sign = before.mark === "-" ? all[i - 2] || {} : before;
      if (piece.number === undefined && !(piece.text !== undefined && readsAsNumber(piece.text))) { return; }
      if (sign.mark === "(" && (all[i - (before.mark === "-" ? 3 : 2)] || {}).word === "known" && after.mark === ")") { return; }
      if (piece.number !== undefined) {
        var opener = all[i - 2] || {};
        if (before.mark === "[" && after.mark === "]" && (opener.word || opener.mark === ")" || opener.mark === "]")) { return; }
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
  function texKey(text) {
    return String(text).replace(/\\[dt]frac/g, "\\frac").replace(/\\left|\\right/g, "").replace(/\^\{(.)\}/g, "^$1").replace(/\s+/g, "");
  }
  // A stated list cut at its commas, leaving alone the commas inside brackets.
  function listed(text) {
    var out = [], deep = 0, from = 0;
    for (var i = 0; i < text.length; i++) {
      if ("{([".indexOf(text[i]) >= 0) { deep += 1; }
      if ("})]".indexOf(text[i]) >= 0) { deep -= 1; }
      if (text[i] === "," && deep === 0) { out.push(text.slice(from, i).trim()); from = i + 1; }
    }
    return out.concat([text.slice(from).trim()]);
  }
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
  function sameOne(text, worked) {
    // Math is compared as it is written: the check writes it one way only, simplified, so that is the form the key prints.
    if (worked instanceof Factored) { return factorKey(text) === factorKey(worked.tex()); }
    if (isMath(worked)) { return texKey(text) === texKey(worked.tex()); }
    // What a check hands back as text is text, and is the same as the stated answer only when it reads the same. It
    // is never read as a number: a date written 6/12 is not the fraction 1/2, and is not the date 1/2 either.
    if (typeof worked === "string") { return asRead(text) === asRead(worked); }
    var stated;
    try { stated = parseAnswer(text); } catch (error) { return false; }
    return stated instanceof F && worked instanceof F && stated.eq(worked);
  }
  // Text with the differences that change nothing taken out: capitals, and how much room the words have.
  function asRead(text) { return String(text).trim().toLowerCase().replace(/\s+/g, " "); }
  // text: the answer as the pack states it. A list of answers matches in any order.
  function same(text, worked) {
    text = String(text);
    if (!(worked instanceof List)) { return sameOne(text, worked); }
    var stated = listed(text), left = worked.items.slice();
    return stated.length === left.length && stated.every(function (part) {
      for (var i = 0; i < left.length; i++) {
        if (sameOne(part, left[i])) { left.splice(i, 1); return true; }
      }
      return false;
    });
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
    function said(value) { try { return show(value, form); } catch (error) { return String(value); } }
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
      // given.eggs has to be a number the problem gives.
      piecesOf(problem[name]).forEach(function (piece, i, all) {
        if (piece.word === "given" && (all[i + 1] || {}).mark === "." && (all[i + 2] || {}).word && !has(problem.given, all[i + 2].word)) {
          note(name + " reads given." + all[i + 2].word + ", and the problem's given has no " + all[i + 2].word + ".");
        }
      });
    });
    ["check", "cross_check"].forEach(function (name) {
      if (!problem[name]) { return; }
      if (onlyRestates(problem[name])) {
        note(name + " only writes the answer down. It has to work the answer out from the numbers in the problem.");
        return;
      }
      var result = go(problem[name]);
      if (result.error) { note(name + " could not be used. " + result.error); return; }
      var worked = revive(result.value);
      if (!same(problem.answer, worked)) {
        // Against text, the stated answer is quoted as the pack wrote it, since that is what was compared.
        note("The pack states " + (typeof worked === "string" ? String(problem.answer).trim() : said(stated)) + " but " + name + " gives " + said(worked) + ".");
      } else if (isMath(worked) && problem.show_as !== "math") {
        note("The answer " + worked + ' is math, with a letter, a root or π in it. Add show_as = "math", so the key typesets it.');
      } else if (typeof worked === "string" && stated instanceof F && said(stated) !== String(problem.answer).trim()) {
        // Text that also reads as a number: the key prints a number from its value, so it would print another thing.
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
    if (typeof value === "object" && value && "n" in value && !(value instanceof F)) { return F(BigInt(value.n), BigInt(value.d)); }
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
  function trapped(problem, go, out) {
    if (onlyRestates(problem.trap) && !readsOff(problem)) {
      out.notes.push("trap only writes the wrong answer down. It has to work it out the way a student with the gap would.");
      return;
    }
    var result = go(problem.trap);
    if (result.error) { out.notes.push("trap could not be used. " + result.error); return; }
    var wrong = revive(result.value);
    if (same(problem.answer, wrong)) {
      out.notes.push("The trap gives the right answer, " + wrong + ", so this problem cannot show the gap. Change the numbers so the gap leads somewhere else.");
      return;
    }
    try { out.trap = show(wrong, formOf(problem)); } catch (error) { out.trap = show(wrong); }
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
    return all.map(function (problem) { return checkProblem(problem, run); });
  }

  return {
    LEVELS: LEVELS, SHOW_AS: SHOW_AS, WRITTEN: WRITTEN, KEPT_IN: KEPT_IN,
    CHECK_NAMES: Object.keys(namesFor(null, null, { kept: {}, known: [] })),
    F: F, P: P, root: rootOf, PI: PI, log: logOf, rounded: rounded, parseAnswer: parseAnswer, formOf: formOf, statedOf: statedOf, show: show, tex: tex,
    segments: segments, fill: fill, fillFigure: fillFigure, runCheck: runCheck, runIn: runIn, judge: judge, onlyRestates: onlyRestates,
    checkProblem: checkProblem, checkPack: checkPack, range: range, sum: sum
  };
});

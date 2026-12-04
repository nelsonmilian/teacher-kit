// Exact fractions, how answers are shown, and the answer checks.
// It runs in the page (as window.KitCore) and under Node (require). It has no dependencies.
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) { module.exports = api; }
  root.KitCore = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var LEVELS = ["practice", "stretch", "challenge"];
  var SHOW_AS = ["integer", "fraction", "mixed", "decimal", "money", "percent", "text"];

  /* ---------- exact fractions ---------- */

  function big(x) {
    if (typeof x === "bigint") { return x; }
    if (typeof x === "number") {
      if (!Number.isInteger(x)) { throw new Error(x + " is not a whole number. Use F(top, bottom) for a fraction."); }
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
  F.prototype.add = function (o) { o = f(o); return F(this.n * o.d + o.n * this.d, this.d * o.d); };
  F.prototype.sub = function (o) { o = f(o); return F(this.n * o.d - o.n * this.d, this.d * o.d); };
  F.prototype.mul = function (o) { o = f(o); return F(this.n * o.n, this.d * o.d); };
  F.prototype.div = function (o) { o = f(o); if (o.n === 0n) { throw new Error("divides by zero"); } return F(this.n * o.d, this.d * o.n); };
  F.prototype.neg = function () { return F(-this.n, this.d); };
  F.prototype.cmp = function (o) { o = f(o); var l = this.n * o.d, r = o.n * this.d; return l < r ? -1 : l > r ? 1 : 0; };
  F.prototype.eq = function (o) { return this.cmp(o) === 0; };
  F.prototype.lt = function (o) { return this.cmp(o) < 0; };
  F.prototype.gt = function (o) { return this.cmp(o) > 0; };
  F.prototype.le = function (o) { return this.cmp(o) <= 0; };
  F.prototype.ge = function (o) { return this.cmp(o) >= 0; };
  F.prototype.isWhole = function () { return this.d === 1n; };
  F.prototype.toString = function () { return this.d === 1n ? String(this.n) : this.n + "/" + this.d; };
  F.prototype.toNumber = function () { return Number(this.n) / Number(this.d); };

  /* ---------- reading a stated answer ---------- */

  var MIXED = /^(-?)(\d+) (\d+)\/(\d+)$/;
  function parseAnswer(text) {
    text = String(text).trim();
    var m = MIXED.exec(text);
    if (m) {
      if (m[4] === "0" || /^0+$/.test(m[4])) { throw new Error("The answer " + text + " divides by zero."); }
      var v = F(m[2]).add(F(m[3], m[4]));
      return m[1] ? v.neg() : v;
    }
    if (/^-?\d+\/\d+$/.test(text)) {
      var parts = text.split("/");
      if (/^0+$/.test(parts[1])) { throw new Error("The answer " + text + " divides by zero."); }
      return F(parts[0], parts[1]);
    }
    if (/^-?\d+$/.test(text)) { return F(text); }
    if (/^-?\d+\.\d+$/.test(text)) {
      var neg = text[0] === "-", body = neg ? text.slice(1) : text, places = body.split(".")[1].length;
      var value = F(body.replace(".", ""), 10n ** BigInt(places));
      return neg ? value.neg() : value;
    }
    return text;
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
    var sign = value.n < 0n ? "-" : "", top = value.n < 0n ? -value.n : value.n, bottom = value.d;
    if (form === "decimal") { return decimalText(value); }
    if (form === "percent") { return decimalText(value.mul(100)) + "%"; }
    if (form === "money") {
      var cents = value.mul(100);
      if (!cents.isWhole()) { throw new Error(value + " dollars is not a whole number of cents."); }
      var c = cents.n < 0n ? -cents.n : cents.n;
      return sign + "$" + (c / 100n) + "." + String(c % 100n).padStart(2, "0");
    }
    if (bottom === 1n) { return top >= 10000n ? sign + withCommas(top) : String(value.n); }
    if (form === "integer") { throw new Error(value + " is not a whole number, so it cannot be shown as integer."); }
    if (form === "mixed" && top > bottom) { return sign + (top / bottom) + " " + (top % bottom) + "/" + bottom; }
    return sign + top + "/" + bottom;
  }

  function escapeTex(text) { return String(text).replace(/([\\{}$%&#_^~])/g, "\\$1"); }

  // The same value written as LaTeX, for the page and the animation.
  function tex(value, form) {
    if (typeof value === "string") { return "\\text{" + escapeTex(value) + "}"; }
    var shown = show(value, form);
    var m = /^(-?)(?:(\d+) )?(\d+)\/(\d+)$/.exec(shown);
    if (m) { return m[1] + (m[2] || "") + "\\frac{" + m[3] + "}{" + m[4] + "}"; }
    return shown.replace(/\$/g, "\\$").replace(/%/g, "\\%");
  }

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
  function segments(text) {
    var out = [], rest = String(text);
    while (rest.length) {
      var open = rest.indexOf("\\(");
      if (open < 0) { splitPlain(rest, out); break; }
      var close = rest.indexOf("\\)", open + 2);
      if (close < 0) { splitPlain(rest, out); break; }
      if (open > 0) { splitPlain(rest.slice(0, open), out); }
      out.push({ tex: rest.slice(open + 2, close).trim() });
      rest = rest.slice(close + 2);
    }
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

  // Run one check: JavaScript that works the answer out and returns it.
  // It can use F, range and sum, and read figure: the picture its problem draws, or null. So a problem that asks
  // what a picture shows takes its answer from the picture's own numbers, and the two cannot disagree.
  // This guards against accidents. It is not a security wall.
  function runCheck(code, figure) {
    var value;
    try {
      value = new Function("F", "range", "sum", "figure", '"use strict";\n' + code)(F, range, sum, figure === undefined ? null : figure);
    } catch (error) {
      return { error: (error && error.message) || String(error) };
    }
    return judge(value);
  }

  // What a check returned, judged as an answer: an exact number or text, nothing else.
  function judge(value) {
    if (value === undefined) { return { error: "The check must end by returning its answer: return ...;" }; }
    if (typeof value === "boolean") { return { error: "The answer must be a number or text, not true or false." }; }
    if (typeof value === "number") {
      if (!Number.isInteger(value)) { return { error: "The answer " + value + " is not exact. Use F(top, bottom) for a fraction." }; }
      return { value: F(value) };
    }
    if (typeof value === "bigint") { return { value: F(value) }; }
    if (value instanceof F) { return { value: value }; }
    if (typeof value === "string") { return { value: value }; }
    return { error: "The answer must be a number or text." };
  }

  // A check has to work the answer out. One that only returns a number or a word is refused.
  var RESTATES = /^return\s*(F\(\s*(-?\d+|"[^"]*"|'[^']*')\s*(,\s*-?\d+\s*)?\)|-?\d+|"[^"]*"|'[^']*')\s*;?$/;
  function onlyRestates(code) { return RESTATES.test(String(code).trim()); }
  function squash(code) { return String(code).replace(/\s+/g, ""); }

  function same(stated, worked) {
    // A check may hand a number back as text: one that joins the places to circle into "1, 3" gives "2" for one place.
    if (stated instanceof F && typeof worked === "string") {
      try { worked = parseAnswer(worked); } catch (error) { return false; }
    }
    if (typeof stated === "string" && typeof worked === "string") { return stated.trim().toLowerCase() === worked.trim().toLowerCase(); }
    if (stated instanceof F && worked instanceof F) { return stated.eq(worked); }
    return false;
  }

  function checkProblem(problem, run) {
    // An open problem asks for an explanation or a drawing. It states no answer, so there is nothing to work out.
    if (problem.open) { return { id: problem.id, ok: true, open: true, notes: [] }; }
    run = run || runCheck;
    // Each run gets its own copy of the picture, so no check can change what the sheet draws.
    var plain = run;
    run = function (code) { return plain(code, problem.figure === undefined ? null : JSON.parse(JSON.stringify(problem.figure))); };
    var notes = [], stated;
    try { stated = parseAnswer(problem.answer); } catch (error) { return { id: problem.id, ok: false, notes: [error.message] }; }
    try { show(stated, problem.show_as); } catch (error) { notes.push(error.message); }
    if (problem.level === "challenge" && !problem.cross_check) {
      notes.push("A challenge problem needs a cross_check: a second, different way of working the answer out.");
    }
    if (problem.cross_check && squash(problem.cross_check) === squash(problem.check)) {
      notes.push("cross_check repeats check. It has to reach the answer a different way.");
    }
    ["check", "cross_check"].forEach(function (name) {
      if (!problem[name]) { return; }
      if (onlyRestates(problem[name])) {
        notes.push(name + " only writes the answer down. It has to work the answer out from the numbers in the problem.");
        return;
      }
      var result = run(problem[name]);
      if (result.error) { notes.push(name + " could not be used. " + result.error); return; }
      var worked = revive(result.value);
      if (!same(stated, worked)) { notes.push("The pack states " + stated + " but " + name + " gives " + worked + "."); }
    });
    var out = { id: problem.id, ok: false, notes: notes };
    if (problem.trap) { trapped(problem, stated, run, out); }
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
  function trapped(problem, stated, run, out) {
    if (onlyRestates(problem.trap)) {
      out.notes.push("trap only writes the wrong answer down. It has to work it out the way a student with the gap would.");
      return;
    }
    var result = run(problem.trap);
    if (result.error) { out.notes.push("trap could not be used. " + result.error); return; }
    var wrong = revive(result.value);
    if (same(stated, wrong)) {
      out.notes.push("The trap gives the right answer, " + wrong + ", so this problem cannot show the gap. Change the numbers so the gap leads somewhere else.");
      return;
    }
    try { out.trap = show(wrong, problem.show_as); } catch (error) { out.trap = show(wrong); }
  }

  // Every problem, and the worked example at the top of the worksheet, which is checked like the rest.
  function checkPack(pack, run) {
    var all = (pack.problem || []).slice();
    if (pack.example) {
      var example = { id: "example", level: "practice" };
      Object.keys(pack.example).forEach(function (key) { example[key] = pack.example[key]; });
      example.id = "example"; example.level = "practice";
      all.unshift(example);
    }
    return all.map(function (problem) { return checkProblem(problem, run); });
  }

  return {
    LEVELS: LEVELS, SHOW_AS: SHOW_AS, F: F, parseAnswer: parseAnswer, show: show, tex: tex,
    segments: segments, runCheck: runCheck, judge: judge, onlyRestates: onlyRestates, checkProblem: checkProblem,
    checkPack: checkPack, range: range, sum: sum
  };
});

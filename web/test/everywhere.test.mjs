// A check runs twice wherever a pack is checked or its page built: as the computer runs it, and in an interpreter.
// Each test holds a way the two, or two computers, once gave different answers, and what must still pass.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import vm from "node:vm";
const require = createRequire(import.meta.url);
const K = require("../core.js");

// The engine and the interpreter in a sandbox of their own, as the command line holds them.
const context = vm.createContext({});
for (const file of ["core.js", "sval.min.js"]) vm.runInContext(readFileSync(new URL("../" + file, import.meta.url), "utf8"), context, { filename: file });
const kit = vm.runInContext(`({
  both: function (text) { return JSON.stringify(KitCore.checkPack(JSON.parse(text), KitCore.bothWays(KitCore.runIn, KitCore.interpreter(Sval)))); },
  there: function (text, limits) { return JSON.stringify(KitCore.checkPack(JSON.parse(text), KitCore.interpreter(Sval, limits))); },
  counted: function (text, limits) { return JSON.stringify(KitCore.checkPack(JSON.parse(text), KitCore.counting(Sval, limits))); },
  counts: function (code) { return KitCore.turnsCounted(function (text) { return new Sval({ ecmaVer: 2019 }).parse(text); }, code); }
})`, context);

function said(result) { return !result.ok ? result.notes.join(" ") : (result.doubts || []).length ? "look: " + result.doubts.join(" ") : "ok"; }
function packOf(problems) {
  return { problem: [].concat(problems).map((problem, at) => ({ id: "p" + (at + 1), level: "practice", ...problem, text: typeof problem.text === "string" ? { en: problem.text } : problem.text })) };
}
// One problem as the device runs it, in the interpreter, both ways as the command line does, and counted in a page.
const here = (problem) => said(K.checkPack(packOf(problem))[0]);
const there = (problem, limits) => said(JSON.parse(kit.there(JSON.stringify(packOf(problem)), limits))[0]);
const both = (problem) => said(JSON.parse(kit.both(JSON.stringify(packOf(problem))))[0]);
const counted = (problem, limits) => said(JSON.parse(kit.counted(JSON.stringify(packOf(problem)), limits))[0]);
// A problem that states the numbers a check uses, so that the check is all a test is about.
const asks = (answer, check, more) => ({ text: "Use 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 20, 30, 40, 50, 99, 100, 150 and 300.", answer: String(answer), check, ...more });

/* ---------- Math is the same number on every device ---------- */

test("Math gives the correctly rounded number, so a check lands on the same one on every device", () => {
  const M = K.Math;
  // The ramp that one device called 101 and another 100.99999999999999.
  assert.equal(M.hypot(20, 99), 101);
  assert.equal(M.hypot(35, 120), 125);
  assert.equal(here({ text: "A ramp rises {given.rise} cm over a run of {given.run} cm. How long is it?", given: { rise: 20, run: 99 }, answer: "101", check: "return Math.hypot(given.rise, given.run);" }), "ok");
  // Each of these is the number nearest the true one, which is what makes it the same everywhere.
  assert.deepEqual([M.sin(1), M.cos(1), M.tan(1), M.exp(1), M.log(2), M.log(10), M.sin(1e22), M.exp(10), M.sinh(1)],
    [0.8414709848078965, 0.5403023058681398, 1.5574077246549023, 2.718281828459045, 0.6931471805599453, 2.302585092994046, -0.8522008497671888, 22026.465794806718, 1.1752011936438014]);
  assert.deepEqual([M.pow(1.05, 30), M.pow(2, 0.5), M.pow(7, 1 / 3), M.pow(10, 21), M.pow(10, -5), M.pow(2, 10), M.pow(-8, 3), M.pow(2, -1074), M.pow(2, 1024)],
    [4.321942375150668, Math.SQRT2, 1.912931182772389, 1e21, 0.00001, 1024, -512, 5e-324, Infinity]);
  assert.deepEqual([M.atan(1) * 4, M.asin(0.5), M.acos(0.5), M.atan2(1, 2), M.cbrt(27), M.log10(1000), M.log2(8), M.log1p(1e-10), M.expm1(1e-10)],
    [Math.PI, 0.5235987755982989, 1.0471975511965979, 0.4636476090008061, 3, 3, 3, 9.999999999500001e-11, 1.00000000005e-10]);
  // What a device already rounds correctly is the device's own.
  assert.equal(M.sqrt, Math.sqrt);
  assert.equal(M.abs, Math.abs);
  // The edges are the edges JavaScript gives.
  assert.ok(Number.isNaN(M.log(-1)) && Number.isNaN(M.pow(-8, 0.5)) && Number.isNaN(M.asin(2)) && Number.isNaN(M.sin(Infinity)));
  assert.deepEqual([M.log(0), M.exp(-800), M.exp(800), M.pow(0, -1), M.atan(Infinity), M.hypot(), M.hypot(3e200, 0), M.hypot(1e-320, 0), M.tanh(100), M.pow(NaN, 0)],
    [-Infinity, 0, Infinity, Infinity, Math.PI / 2, 0, 3e200, 1e-320, 1, 1]);
  assert.ok(Object.is(M.sin(-0), -0) && Object.is(M.atan2(-0, -1), -Math.PI) && Object.is(M.cbrt(-8), -2));
});

test("a quotient of logs that is a hair from a whole number is refused the same way everywhere, with the exact way to write it", () => {
  const levels = { text: "How many times is {given.b} multiplied to make {given.v}?", given: { v: 243, b: 3 }, answer: "5" };
  assert.match(here({ ...levels, check: "return Math.floor(Math.log(given.v) / Math.log(given.b));" }), /^check could not be used\. Math\.floor\(4\.999999999999999\): 4\.999999999999999 is too near 5/);
  assert.equal(here({ ...levels, check: "return log(given.v, given.b);" }), "ok");
  assert.equal(both({ ...levels, check: "return log(given.v, given.b);" }), "ok");
});

test("** is refused, with the two ways that give one number everywhere", () => {
  assert.match(here(asks(1024, "return 2 ** 10;")), /^check uses \*\*\. .* F\(2\)\.pow\(64\) is exact at any size, and Math\.pow\(1\.05, 30\) is the same decimal on every device\.$/);
  assert.match(here(asks(1024, "var n = 2; n **= 10; return n;")), /^check uses \*\*/);
  assert.equal(both(asks(1024, "return Math.pow(2, 10);")), "ok");
  assert.equal(both(asks(1024, "return F(2).pow(10);")), "ok");
  // A comment and the words of a text are not code.
  assert.equal(both(asks(1024, 'var note = "2 ** 10"; /* 2 ** 10 */ return F(2).pow(10); // 2 ** 10')), "ok");
});

/* ---------- chance, the clock and the language of the device ---------- */

test("random(seed) gives the same numbers every time, and Math.random is refused", () => {
  const first = K.CHECK_RANDOM(7), again = K.CHECK_RANDOM(7), other = K.CHECK_RANDOM(8);
  assert.deepEqual([first(), first()], [0.011704753153026104, 0.06195825757458806]);
  assert.deepEqual([again(), again(), again.whole(1, 6), again.pick([10, 20, 30]), again.shuffled([1, 2, 3, 4, 5]).join("")], [0.011704753153026104, 0.06195825757458806, 6, 30, "51423"]);
  assert.notEqual(other(), 0.011704753153026104);
  const flips = { text: "Flip a coin {given.n} times in a simulation: a flip is heads where the number drawn is below 0.5. How many heads does this run give?", given: { n: 1000 } };
  const check = "var next = random(7), heads = 0; for (var i = 0; i < given.n; i++) { if (next() < 0.5) { heads += 1; } } return heads;";
  const heads = K.runCheck(check, null, { n: 1000 }).value.toString();
  // The run is the same run each time, in each place, and the number it starts from is not a number of the problem.
  assert.equal(here({ ...flips, answer: heads, check }), "ok");
  assert.equal(both({ ...flips, answer: heads, check }), "ok");
  assert.match(here({ ...flips, answer: heads, check: "var heads = 0; for (var i = 0; i < given.n; i++) { if (Math.random() < 0.5) { heads += 1; } } return heads;" }),
    /^check could not be used\. Math\.random gives another number every time, .* random\(seed\) gives numbers that look random and are the same every time/);
  assert.match(here({ ...flips, answer: heads, check: "return random()();" }), /random takes a whole number to start from, as random\(7\)/);
});

test("a date has no time zone and no now, so a weekday is the same weekday on every device", () => {
  const day = { text: "What day of the week is 2025-07-04, at 23:30? Answer 0 for Sunday up to 6 for Saturday.", answer: "5" };
  assert.equal(both({ ...day, check: "return new Date(2025, 6, 4).getDay();" }), "ok");
  assert.equal(both({ ...day, check: 'return new Date("2025-07-04").getDay();' }), "ok");
  assert.equal(both({ ...day, check: 'return new Date("2025-07-04T23:30").getDay();' }), "ok");
  // Across the day the clocks go back, where a device in that time zone once counted 35 days and an hour.
  assert.equal(both({ text: "How many days are there from 2025-10-01 to 2025-11-05?", answer: "35", check: 'return (new Date("2025-11-05") - new Date("2025-10-01")) / known(86400000);' }), "ok");
  assert.match(here({ ...day, check: "return new Date().getDay();" }), /new Date\(\) is the time now, which is another time each time the check runs\. Give the date: new Date\(2025, 6, 4\)/);
  assert.match(here({ ...day, check: "return new Date(Date.now()).getDay();" }), /Date\.now\(\) is the time now/);
  assert.match(here({ ...day, check: 'return new Date("July 4, 2025").getDay();' }), /The date "July 4, 2025" is read one way on one device and another way on the next\. Write a date as year, month and day: new Date\("2025-07-04"\)/);
  assert.match(here({ ...day, check: 'return new Date("2025-07-04").toLocaleDateString().length;' }), /A date's toLocaleString\(\) writes a number, a date or a word the way of the device it runs on/);
  // Once the check has run, the device's own clock is the device's own again.
  assert.notEqual(Date.prototype.getDay, Date.prototype.getUTCDay);
  assert.equal(typeof Date.now(), "number");
});

test("what is written the way of the device's language is refused", () => {
  assert.match(here(asks(7, "return (1234.5).toLocaleString().length;")), /number\.toLocaleString\(\) writes a number, a date or a word the way of the device it runs on, which is another way on the next device\. The key writes a number each language's way itself: return the number\./);
  assert.match(here(asks(1, 'return "a".localeCompare("b") < 0 ? 1 : 0;')), /text\.localeCompare\(\) writes .* Compare text with < and >/);
  assert.match(here(asks(7, 'return new Intl.NumberFormat("es").format(1234.5).length;')), /^check uses Intl, which is not part of a check: .* The key writes a number each language's way itself: return the number\.$/);
  assert.equal((1234.5).toLocaleString("en-US"), "1,234.5", "and the device's own is back after");
});

/* ---------- an order is a number ---------- */

test("sort is refused a comparison that answers true or false, which orders a list one way here and another way there", () => {
  const median = { text: "What is the median of {given.list}?", given: { list: [12, 7, 15, 3, 9, 20, 1] }, answer: "9" };
  assert.match(here({ ...median, check: "var s = given.list.slice().sort(function (a, b) { return a > b; }); return s[3];" }),
    /sort was handed a way to compare that answers true or false\. It has to answer with a number: .* as list\.sort\(function \(a, b\) \{ return a - b; \}\)\. Data\(list\)\.sorted\(\) puts numbers in order\./);
  assert.match(here({ ...median, check: "var s = given.list.slice().sort(function (a, b) { a - b; }); return s[3];" }), /sort was handed a way to compare that answers nothing \(it does not return\)/);
  assert.equal(both({ ...median, check: "var s = given.list.slice().sort(function (a, b) { return a - b; }); return s[3];" }), "ok");
  assert.equal(both({ ...median, check: "return Data(given.list).median();" }), "ok");
  assert.deepEqual([3, 1, 2].sort((a, b) => a > b).length, 3, "and the device's own sort is back after");
});

/* ---------- what only some places have ---------- */

test("a name that only some of the places have is refused in all of them, and a check's own name is its own", () => {
  const roots = { text: "Solve \\(x^2 - 5x + 6 = 0\\).", answer: "2, 3" };
  for (const [code, word] of [["return [2, new URL('https://example.com').pathname.length + 2];", "URL"], ["return structuredClone([2, 3]);", "structuredClone"],
    ["console.log(2); return [2, 3];", "console"], ["return [2, atob('Mw==') * 1];", "atob"], ["return globalThis.Array.of(2, 3);", "globalThis"],
    ["setTimeout(function () {}, 0); return [2, 3];", "setTimeout"], ["return Function('return [2, 3]')();", "Function"], ["return eval('[2, 3]');", "eval"], ["return self.Array.of(2, 3);", "self"]]) {
    const note = here({ ...roots, check: code });
    assert.match(note, new RegExp("^check uses " + word + ", which is not part of a check: it is there in some of the places a check runs and not in others"), code);
    assert.equal(there({ ...roots, check: code }), note, "the interpreter says the same of " + word);
  }
  assert.match(here({ ...roots, check: "console.log(2); return [2, 3];" }), /Take it out: a check works its answer out and returns it\./);
  // The same word as a name the check declares, as a part of something, or inside text, is the check's own.
  const pair = { text: "Write {given.a} and the number after it.", given: { a: 2 }, answer: "2, 3" };
  for (const code of ["var window = [given.a, given.a + 1]; return window;", "function next(self) { return [self, self + 1]; } return next(given.a);",
    "var seen = { process: given.a }; return [seen.process, seen.process + 1];", 'var console = "a"; return [given.a, given.a + console.length];',
    "var both = [given.a + 1, given.a].map(function (performance) { return performance; }); return both.reverse();", "return [given.a, given.a + 1].map(crypto => crypto);",
    "try { F(given.a).div(0); } catch (process) { return [given.a, given.a + 1]; }", "var { length: self } = [given.a]; return [given.a, given.a + self];"]) {
    assert.equal(both({ ...pair, check: code }), "ok", code);
  }
  // A list a check makes is a list wherever it is asked: the command line once said it was not.
  for (const made of ["[given.a, given.a + 1]", "range(given.a, given.a + 2)", "given.list.map(function (x) { return x + given.a - 1; })"]) {
    assert.equal(both({ ...pair, given: { a: 2, list: [1, 2] }, text: "Write {given.a} and the number after it, one more than each of {given.list}.",
      check: "var r = " + made + "; if (!(r instanceof Array) || r.constructor !== Array || !(given.list instanceof Array)) { throw new Error('not a list'); } return r;" }), "ok", made);
  }
  assert.equal(both({ ...pair, check: "try { F(given.a).div(0); } catch (e) { if (!(e instanceof Error)) { throw new Error('not an error'); } } return [given.a, given.a + 1];" }), "ok");
});

test("a function newer than some devices is refused, with the older way to write it", () => {
  const last = { text: "What is the last of {given.list}?", given: { list: [4, 8, 6] }, answer: "6" };
  assert.match(here({ ...last, check: "return given.list.at(-1);" }), /list\.at\(\) is newer than some of the devices a page opens on, where the check would fail\. Write list\[list\.length - 1\] for the last one\./);
  assert.match(here({ ...last, answer: "8", check: "return given.list.toSorted(function (a, b) { return a - b; })[2];" }), /list\.toSorted\(\) is newer .* Write list\.slice\(\)\.sort\(compare\), or Data\(list\)\.sorted\(\)\./);
  assert.match(here({ ...last, check: "return Object.hasOwn(given, 'list') ? given.list[2] : 0;" }), /Object\.hasOwn\(\) is newer .* Write Object\.prototype\.hasOwnProperty\.call\(thing, name\)\./);
  assert.match(here({ ...last, check: "return given.list.findLast(function (x) { return x > 0; });" }), /list\.findLast\(\) is newer/);
  assert.equal(both({ ...last, check: "return given.list[given.list.length - 1];" }), "ok");
  // The engine's own .at(), the value of a polynomial, is not a list's.
  assert.equal(both({ text: "What is \\(x^2 + 1\\) at x = 3?", answer: "10", check: 'return P("x").pow(2).add(1).at(3);' }), "ok");
  assert.equal([4, 8, 6].at(-1), 6, "and the device's own is back after");
});

/* ---------- JavaScript that the interpreter cannot read ---------- */

test("JavaScript newer than the interpreter reads is refused by name in every place, with the way to write it", () => {
  const twelve = { text: "What is {given.a} times {given.b}?", given: { a: 3, b: 4 }, answer: "12" };
  const NEWER = "The interpreter that checks each answer again as the page is built reads the JavaScript of 2019, so the check would fail there. ";
  assert.equal(here({ ...twelve, check: "return given?.a * given.b;" }), "check uses ?. to read a part that may not be there. " + NEWER + "Write it out: value && value.part.");
  assert.equal(here({ ...twelve, check: "return (given.a ?? 1) * given.b;" }), "check uses ?? for a value that may be missing. " + NEWER + "Write it out: value === undefined ? other : value.");
  assert.equal(here({ ...twelve, check: "var a = 0; a ||= given.a; return a * given.b;" }), "check uses ||= or &&=. " + NEWER + "Write it out: a = a || b.");
  assert.match(here({ ...twelve, check: "return BigInt(given.a) * 4n;" }), /^check writes a number with an n after it, as 12n\. .* F is exact at any size: F\(12\), F\(2\)\.pow\(64\)/);
  assert.match(here({ text: "How many meters are {given.km} km?", given: { km: 3 }, answer: "3000", check: "return given.km * 1_000;" }), /^check writes a number with _ between its digits, as 1_000\. .* Write the digits together: 1000\.$/);
  assert.match(here({ ...twelve, check: 'return "a12".replace(/(?<=a)\\d+/, "") === "a" ? 12 : 0;' }), /^check has a pattern that looks behind, \(\?<= \) or \(\?<! \), which older tablets cannot read/);
  // Each is said of a cross_check and of a trap as well.
  assert.match(here({ ...twelve, check: "return given.a * given.b;", trap: "return given?.a + given.b;" }), /^trap uses \?\./);
  // What only looks like one of them is plain JavaScript: a choice with a decimal, a pattern, the words of a text.
  for (const code of ["return given.a > 2 ? given.a * given.b : known(.5);", 'return /a?b??/.test("ab") ? given.a * given.b : 0;', 'var note = "a ?? b ?. c ||= d **"; return given.a * given.b; // 1_000 and 12n',
    "var a = given.a || 0, b = given.b && given.b; return a * b; // a ??= b", "var name1_2 = given.a, n = given.b; return name1_2 * n;"]) {
    assert.equal(both({ ...twelve, check: code }), "ok", code);
  }
});

test("what the interpreter cannot read at all is refused on the command line, where a check runs both ways", () => {
  const twelve = { text: "What is {given.a} times {given.b}?", given: { a: 3, b: 4 }, answer: "12" };
  const field = "class Pair { a = given.a; times(b) { return this.a * b; } }\nreturn new Pair().times(given.b);";
  assert.equal(here({ ...twelve, check: field }), "ok", "the device itself reads a field in a class");
  assert.equal(both({ ...twelve, check: field }), "check could not be used. It is written in JavaScript that not every place a check runs can read. The interpreter that checks each answer again as the page is built " +
    "reads the JavaScript of 2019, and stops at line 1: Unexpected token. Write it without ?., ??, ||=, 1_000, 12n, a name that starts with # and fields in a class.");
  // The same class written the 2019 way.
  assert.equal(both({ ...twelve, check: "class Pair { constructor() { this.a = given.a; } times(b) { return this.a * b; } }\nreturn new Pair().times(given.b);" }), "ok");
  // A large whole number stepped with ++ works on the device and not in the interpreter.
  assert.match(both({ ...twelve, check: "var n = BigInt(given.a * given.b - 1); n++; return n;" }),
    /^check could not be used\. It works where the device runs the check itself and fails in the interpreter that checks each answer again as the page is built, which cannot raise a BigInt to a power or step one with \+\+ .* F is exact at any size: F\(2\)\.pow\(64\), F\(n\)\.add\(1\)\.$/);
  assert.equal(both({ ...twelve, check: "return F(given.a * given.b - 1).add(1);" }), "ok");
});

test("a check that gives one answer on the device and another in the interpreter is refused on the command line", () => {
  const one = asks(1, "function f() { return typeof this; }\nreturn f() === 'undefined' ? 1 : 2;");
  assert.equal(here(one), "ok");
  assert.equal(there({ ...one, answer: "2" }), "ok", "the interpreter hands a plain function something as its this");
  assert.equal(both(one), "check could not be used. It gives 1 where the device runs the check itself and 2 in the interpreter that checks each answer again as the page is built. " +
    "The two read some JavaScript differently: this outside an object, a function made inside a loop, a name that is never declared. Write that part more plainly, so that the check gives one answer in every place.");
  // A value kept for the steps is compared as the answer is.
  const kept = { text: "What is {given.a} minus 2? (Use 3 and 4.)", given: { a: 3 }, answer: "1", solution: { en: ["It sees {kept.seen}.", "So {}."] },
    check: "function f() { return typeof this; }\nkeep('seen', f() === 'undefined' ? 3 : 4); return given.a - 2;" };
  assert.match(both(kept), /^check could not be used\. It keeps seen = 3 where the device runs the check itself and seen = 4 in the interpreter/);
  // this inside an object is the object in both, and a function made in a loop keeps its own turn in both.
  assert.equal(both(asks(6, "var o = { n: 3, twice: function () { return this.n * 2; } }; return o.twice();")), "ok");
  assert.equal(both(asks(3, "var made = []; for (let i = 0; i < 3; i++) { made.push(function () { return i; }); } return made[0]() + made[1]() + made[2]();")), "ok");
  assert.equal(both(asks(4, "var made = []; for (let i = 0, j = 4; i < 3; i++, j--) { made.push(function () { return i + j; }); } return made[1]();")), "ok");
});

/* ---------- how far a check may go ---------- */

test("the interpreter counts a check's turns and stops it by the count, the same on a fast device and a slow one", () => {
  const sum = { text: "Add the whole numbers from 1 to {given.n}.", given: { n: 400 }, answer: "80200" };
  const loop = "var s = 0; for (var i = 1; i <= given.n; i++) { s += i; } return s;";
  assert.equal(there({ ...sum, check: loop }), "ok");
  assert.equal(there({ ...sum, check: loop }, { turns: 402 }), "ok", "400 turns and the check itself");
  assert.equal(there({ ...sum, check: loop }, { turns: 300 }), "check could not be used. It takes more than 300 turns of its loops and calls. The interpreter that checks each answer again as the page is built runs a check a step at a time, " +
    "and that many would keep the build waiting. Find a shorter way: stop the loop where the answer is found, loop over fewer numbers, or count with a formula.");
  // A loop without braces, a while, a do, a call in each turn and a loop in a loop are all counted.
  for (const code of ["var s = 0; for (var i = 1; i <= given.n; i++) s += i; return s;", "var s = 0, i = 0; while (i < given.n) s += ++i; return s;", "var s = 0, i = 0; do s += ++i; while (i < given.n); return s;",
    "var s = 0, list = []; for (var i = 1; i <= given.n; i++) { list.push(i); } list.forEach(function (x) { s += x; }); return s;",
    "var side = known(20), s = 0; for (var i = 1; i <= side; i++) { for (var j = 1; j <= side; j++) { s += 1; } } return s + given.n * (given.n + 1) / 2 - s;", "var s = 0; for (var x of range(1, given.n + 1)) { s += x; } return s;"]) {
    assert.equal(there({ ...sum, check: code }), "ok", code);
    assert.match(there({ ...sum, check: code }, { turns: 300 }), /It takes more than 300 turns/, code);
    assert.equal(both({ ...sum, check: code }), "ok", code);
  }
  // On the command line a check past the count is refused though the computer itself would finish it.
  const far = { text: "How many whole numbers from 1 to {given.n} are perfect squares?", given: { n: 3000000 }, answer: "1732" };
  assert.match(both({ ...far, check: "var c = 0; for (var k = 1; k <= given.n; k++) { if (Number.isInteger(Math.sqrt(k))) { c += 1; } } return c;" }), /^check could not be used\. It takes more than 1,000,000 turns of its loops and calls\./);
  assert.equal(both({ ...far, check: "var c = 0; for (var k = 1; k * k <= given.n; k++) { c += 1; } return c;" }), "ok");
});

test("a check that never ends is stopped by the count, and the problems after it are still checked", () => {
  const stuck = asks(5, "var n = 0; while (true) { n += 1; }"), fine = asks(5, "return 2 + 3;");
  for (const run of [kit.there, kit.counted]) {
    const results = JSON.parse(run(JSON.stringify(packOf([stuck, fine])), { turns: 20000 }));
    assert.match(said(results[0]), /^check could not be used\. It takes more than 20,000 turns of its loops and calls\./);
    assert.equal(said(results[1]), "ok");
  }
  // A check cannot catch the count and carry on as if it had finished.
  assert.match(there(asks(5, "var n = 0; try { while (true) { n += 1; } } catch (e) { return 5; }"), { turns: 20000 }), /It takes more than 20,000 turns/);
  assert.match(counted(asks(5, "var n = 0; try { while (true) { n += 1; } } catch (e) { return 5; }"), { turns: 20000 }), /It takes more than 20,000 turns/);
});

test("a function may call itself 100 deep and no deeper, wherever the interpreter runs it", () => {
  const sum = (n) => ({ text: "Add the whole numbers from 1 to {given.n}.", given: { n }, answer: String(n * (n + 1) / 2), check: "function s(n) { return n === 0 ? 0 : n + s(n - 1); }\nreturn s(given.n);" });
  assert.equal(both(sum(99)), "ok");
  assert.equal(here(sum(600)), "ok", "the device itself goes deeper");
  const DEEP = "check could not be used. It calls itself more than 100 deep. The interpreter that checks each answer again as the page is built cannot go much deeper on every computer. " +
    "Use a loop in place of a function that calls itself that many times.";
  assert.equal(both(sum(600)), DEEP);
  assert.equal(there(sum(100)), DEEP);
  assert.equal(counted(sum(100)), DEEP);
  // An arrow, a function with nothing in it and one that ends by an error leave the depth where it was.
  assert.equal(both({ ...sum(99), check: "var s = n => n === 0 ? 0 : n + s(n - 1); return s(given.n);" }), "ok");
  assert.equal(both(asks(7, "function nothing() {}\nfor (var i = 0; i < 300; i++) { nothing(); }\nreturn 7;")), "ok");
  assert.equal(both(asks(8, "function strict() { 'use strict' }\nfor (var i = 0; i < 300; i++) { strict(); }\nreturn 8;")), "ok");
  assert.equal(both(asks(40, "function down(n) { if (n === 0) { throw new Error('bottom'); } return down(n - 1); }\nvar hits = 0;\nfor (var i = 0; i < 40; i++) { try { down(30); } catch (e) { hits += 1; } }\nreturn hits;")), "ok");
  assert.equal(both(asks(3, "function* each() { yield 1; yield 2; }\nvar s = 0; for (var v of each()) { s += v; }\nreturn s;")), "ok");
  assert.equal(both(asks(10, "class A { constructor(n) { this.n = n; } twice() { return this.n * 2; } get half() { return this.n / 2; } }\nclass B extends A { constructor(n) { super(n + 1); } }\nreturn new B(3).twice() + new A(4).half;")), "ok");
});

test("the count is written into the code without changing what the code does", () => {
  // Each line is a way the count could break a check: a return with nothing after it, brackets, a line without its semicolon.
  const written = kit.counts('var f = n => n + 1; function g() { "use strict"\n try { return f(1) } catch (e) { return 0 } }\nfor (;;) for (;;) g()');
  assert.equal(written, 'var f = n => (__kitIn(), __kitOut((n + 1))); function g() { "use strict"; var __kitDeep = __kitIn();\n try { return __kitOut(( f(1))) } catch (e) { __kitBack(__kitDeep); return __kitOut(( 0)) } ; __kitOut(); }\n' +
    "for (;;) { __kitTurn(); for (;;) { __kitTurn(); g() } }");
  for (const [answer, code] of [[8, "var f = n => (n, n * 2); return f(4);"], [4, "var f = n => ({ a: n }); return f(4).a;"], [2, "function f(n) { if (n > 3) return\n; return n }\nreturn f(2)"],
    [5, "function f(n) { if (n > 3) { return; } return n; }\nreturn f(9) === undefined ? 5 : 0;"], [6, "var g = function (a, b) { return (a, b) }\nreturn g(1, 6)"],
    [9, "function f(a = () => 4) { return a() + 5 }\nreturn f()"], [3, "var o = { get three() { return 3 }, f() { return this.three } }\nreturn o.f()"],
    [7, "label: for (var i = 0; i < 9; i++) { for (var j = 0; j < 9; j++) { if (i + j === 7) break label } }\nreturn i + j"], [10, "var s = 0; for (var k in { a: 1, b: 2 }) s += 5\nreturn s"],
    [20, "var s = 0, i = 0; do { if (i % 2) continue; s += 5 } while (++i < 8)\nreturn s"], [1, "var n = 2 + 1; switch (n) { case 3: return n - 2; default: return 0 }"],
    [40, "function outer() { function inner() { return 10 } return inner() + [1, 2].map(x => x * inner()).reduce((a, b) => a + b, 0) - 10 }\nreturn outer() + 10"]]) {
    for (const run of [here, there, counted, both]) { assert.equal(run(asks(answer, code)), "ok", code); }
  }
});

/* ---------- the engine, a pack at a time ---------- */

test("a pack is checked one problem at a time for a page that watches, and a problem already checked is not checked again", () => {
  const pack = packOf([asks(5, "return 2 + 3;"), asks(7, "return 3 + 4;"), asks(9, "return 4 + 5;")]);
  const seen = [], ran = [];
  const run = (code, names) => { ran.push(code); return K.runIn(code, names); };
  const first = K.checkPack(pack, run, { before: (at, id) => seen.push("start " + at + " " + id), after: (at, results) => seen.push("done " + at + " " + results[0].ok) });
  assert.deepEqual(seen, ["start 0 p1", "done 0 true", "start 1 p2", "done 1 true", "start 2 p3", "done 2 true"]);
  ran.length = 0;
  const stopped = [{ id: "p2", ok: false, notes: ["Its checks were stopped."] }];
  const again = K.checkPack(pack, run, { have: (at) => (at === 0 ? [first[0]] : at === 1 ? stopped : null) });
  assert.deepEqual(ran, ["return 4 + 5;"]);
  assert.deepEqual(again.map(said), ["ok", "Its checks were stopped.", "ok"]);
});

test("what a device does its own way is put back after a check, whether it ends, fails or is run inside another", () => {
  const sort = Array.prototype.sort, day = Date.prototype.getDay, written = Number.prototype.toLocaleString;
  const same = () => assert.ok(Array.prototype.sort === sort && Date.prototype.getDay === day && Number.prototype.toLocaleString === written);
  K.runCheck("return 1;", null, null); same();
  K.runCheck("throw new Error('no');", null, null); same();
  K.runCheck("return [3, 1].sort(function (a, b) { return a > b; })[0];", null, null); same();
  K.checkPack(packOf([asks(5, "return 2 + 3;"), asks(5, "throw new Error('no');")])); same();
  // The engine's own answers are worked out with the steady functions too.
  assert.equal(K.runCheck("return rounded(normal(0, 1).below(1), 0.0001);", null, null).value.toString(), "8413/10000");
});

/* ---------- the guide ---------- */

test("the guide's examples of a check that gives one answer everywhere are confirmed both ways, and what it says is refused is", () => {
  const guide = readFileSync(new URL("../../reference/pack-format.md", import.meta.url), "utf8");
  const part = guide.split("- **One answer on every computer:**")[1].split("\n## ")[0];
  const shown = part.split("```\n")[1].split("```")[0];
  const examples = [...shown.matchAll(/^answer = "([^"]*)".*\n(?:show_as = "(\w+)"\n)?check = (?:'''\n([\s\S]*?)'''|'(.*)')$/gm)].map((m) => ({ answer: m[1], show_as: m[2], check: m[3] || m[4] }));
  // What each example's problem says, in the order the guide shows them.
  const asked = [
    { text: "A spinner has the numbers 1 to {given.sides}. A computer spins it {given.spins} times, from seed {given.seed}. How many spins land on {given.sides}?", given: { sides: 6, spins: 30, seed: 7 } },
    { text: "How many days are there from {given.start} to {given.end}?", given: { start: "2027-11-01", end: "2028-03-01" } },
    { text: "Five runners finish in {given.times} seconds. Write the {given.places} fastest times, fastest first.", given: { times: [58, 61, 55, 64, 59], places: 3 } },
    { text: "What is 1 dollar worth after {given.years} years at {given.percent}% a year, to the nearest cent?", given: { percent: 5, years: 30 } }
  ];
  assert.equal(examples.length, asked.length);
  examples.forEach((example, at) => {
    const problem = { ...asked[at], answer: example.answer, check: example.check, ...(example.show_as ? { show_as: example.show_as } : {}) };
    assert.equal(both(problem), "ok", example.check);
  });
  // What the guide's sentences say of a date, a draw and a sort.
  const day = { text: "Read the date 2028-03-01, at 14:30. (Use 2, 3, 14, 30 and 2028.)", answer: "14" };
  assert.equal(both({ ...day, check: 'return new Date("2028-03-01T14:30").getHours();' }), "ok");
  assert.equal(both({ ...day, answer: "3", check: "return new Date(2028, 2, 1).getDay();" }), "ok");
  assert.match(both({ ...day, check: 'return new Date("March 1, 2028").getHours() + 14;' }), /^check could not be used\. The date "March 1, 2028" is read one way on one device and another way on the next\./);
  assert.match(both({ ...day, answer: "1", check: 'return isNaN(new Date("2028-02-30").getTime()) ? 1 : 0;' }), /^(ok|look: )/);
  for (const [code, refused] of [["return [3, 14, 2].sort(function (a, b) { return a > b; })[2];", /^check could not be used\. sort was handed a way to compare that answers true or false\./],
    ["return [3, 14, 2].at(-2);", /^check could not be used\. list\.at\(\) is newer than some of the devices a page opens on/],
    ["return [3, 14, 2].toSorted()[0] + 12;", /^check could not be used\. list\.toSorted\(\) is newer than some of the devices/],
    ["return Object.hasOwn({ a: 14 }, 'a') ? 14 : 2;", /^check could not be used\. Object\.hasOwn\(\) is newer than some of the devices/],
    ["return new Set([3, 14]).union(new Set([2])).size + 11;", /^check could not be used\. set\.union\(\) is newer than some of the devices/],
    ["return Math.floor(Math.random() * 2) + 14;", /Math\.random/],
    ["return (14).toLocaleString().length + 12;", /^check could not be used\. number\.toLocaleString\(\) writes a number, a date or a word the way of the device/]]) {
    assert.match(both({ ...day, check: code }), refused, code);
    assert.match(here({ ...day, check: code }), refused, code);
  }
});

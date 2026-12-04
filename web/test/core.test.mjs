// The core runs in the page and under Node: exact fractions, how answers are shown, and the answer checks.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const K = require("../core.js");
const { F } = K;

test("a whole number is read exactly", () => assert.ok(K.parseAnswer("12").eq(12)));
test("a fraction is read exactly", () => assert.ok(K.parseAnswer("7/5").eq(F(7, 5))));
test("a mixed number is read as one value", () => assert.ok(K.parseAnswer("1 2/5").eq(F(7, 5))));
test("a negative mixed number keeps its sign", () => assert.ok(K.parseAnswer("-1 1/2").eq(F(-3, 2))));
test("a decimal is read exactly, not as a float", () => assert.ok(K.parseAnswer("0.1").eq(F(1, 10))));
test("words stay words", () => assert.equal(K.parseAnswer("Tuesday"), "Tuesday"));
test("a zero denominator is refused", () => assert.throws(() => K.parseAnswer("3/0"), /zero/));

test("fractions reduce and compare exactly", () => {
  assert.ok(F(6, 8).eq(F(3, 4)));
  assert.ok(F(3, 5).add(F(4, 5)).eq(F(7, 5)));
  assert.ok(F(18, 30).gt(F(20, 35)));
  assert.equal(String(F(-6, 4)), "-3/2");
});

test("show: whole number plain, large ones with commas", () => {
  assert.equal(K.show(F(12)), "12");
  assert.equal(K.show(F(12500)), "12,500");
});
test("show: fractions in simplest form and mixed on request", () => {
  assert.equal(K.show(F(6, 8)), "3/4");
  assert.equal(K.show(F(7, 5), "mixed"), "1 2/5");
  assert.equal(K.show(F(-3, 2), "mixed"), "-1 1/2");
  assert.equal(K.show(F(3), "mixed"), "3");
  assert.equal(K.show(F(3, 4), "mixed"), "3/4");
});
test("show: decimals, money and percents", () => {
  assert.equal(K.show(F(15, 4), "decimal"), "3.75");
  assert.equal(K.show(F(1, 20), "decimal"), "0.05");
  assert.equal(K.show(F(7, 2), "money"), "$3.50");
  assert.equal(K.show(F(9, 20), "percent"), "45%");
});
test("show: forms an answer cannot take are refused", () => {
  assert.throws(() => K.show(F(1, 3), "decimal"), /decimal/);
  assert.throws(() => K.show(F(1, 8), "money"), /cent/);
  assert.throws(() => K.show(F(1, 2), "roman"), /show_as/);
});
test("tex: a checked value written as LaTeX", () => {
  assert.equal(K.tex(F(7, 5), "mixed"), "1\\frac{2}{5}");
  assert.equal(K.tex(F(3, 4)), "\\frac{3}{4}");
  assert.equal(K.tex(F(9, 20), "percent"), "45\\%");
  assert.equal(K.tex(F(7, 2), "money"), "\\$3.50");
  assert.equal(K.tex("Lila"), "\\text{Lila}");
});

test("segments: math in \\( \\) and plain fractions become LaTeX, the rest stays text", () => {
  assert.deepEqual(K.segments("Maya ran 3/5 of a mile"), [
    { text: "Maya ran " }, { tex: "\\frac{3}{5}" }, { text: " of a mile" }]);
  assert.deepEqual(K.segments("It is 1 2/5 miles"), [{ text: "It is " }, { tex: "1\\frac{2}{5}" }, { text: " miles" }]);
  assert.deepEqual(K.segments("So \\(5 \\times 3 = 15\\)."), [{ text: "So " }, { tex: "5 \\times 3 = 15" }, { text: "." }]);
  assert.deepEqual(K.segments("born 3/14/2016"), [{ text: "born 3/14/2016" }]);
});

test("a check gives its answer", () => assert.ok(K.runCheck("return F(3, 5).add(F(4, 5));").value.eq(F(7, 5))));
test("a whole-number answer comes back exact", () => assert.ok(K.runCheck("return sum(range(1, 11));").value.eq(55)));
test("a text answer comes back as text", () => assert.equal(K.runCheck("return 'Tuesday';").value, "Tuesday"));
test("a non-whole number is refused because it is not exact", () => assert.match(K.runCheck("return 7 / 5;").error, /exact/));
test("true or false is refused", () => assert.match(K.runCheck("return 3 > 2;").error, /number or text/));
test("a check that returns nothing is refused", () => assert.match(K.runCheck("var total = 3 + 4;").error, /return/));
test("an error inside a check is reported", () => assert.match(K.runCheck("return F(1, 0);").error, /zero/));

const RIGHT = { id: "p1", level: "practice", answer: "1 2/5", check: "return F(3, 5).add(F(4, 5));" };
const ok = (problem) => K.checkProblem(problem);

test("a problem whose check agrees passes", () => assert.ok(ok(RIGHT).ok));
test("a wrong stated answer fails and names both values", () => {
  const result = ok({ ...RIGHT, answer: "7/10" });
  assert.ok(!result.ok);
  assert.match(result.notes[0], /7\/10/);
  assert.match(result.notes[0], /7\/5/);
});
test("a second check that disagrees fails", () => assert.ok(!ok({ ...RIGHT, cross_check: "return F(7, 10);" }).ok));
test("a challenge problem needs a second check", () => {
  const result = ok({ ...RIGHT, level: "challenge" });
  assert.ok(!result.ok);
  assert.match(result.notes[0], /cross_check/);
});
test("text answers match whatever the capitals", () =>
  assert.ok(ok({ id: "p1", level: "practice", answer: "tuesday", check: "return ['Monday', 'Tuesday'][8 % 7];" }).ok));
test("a check that only restates the answer is refused", () => {
  for (const check of ["return F(7, 5);", "return 6;", "return 'Ana';"]) {
    const result = ok({ id: "p1", level: "practice", answer: "7/5", check });
    assert.ok(!result.ok, check);
    assert.match(result.notes[0], /work the answer out/);
  }
});
test("a second check that copies the first is refused", () => {
  const result = ok({ ...RIGHT, cross_check: "return F(3,5).add(F(4,5));" });
  assert.ok(!result.ok);
  assert.match(result.notes.join(" "), /different/);
});
test("a pack asking for a form the answer cannot take fails", () => {
  const result = ok({ id: "p1", level: "practice", answer: "1/3", show_as: "decimal", check: "return F(1).div(3);" });
  assert.ok(!result.ok);
  assert.match(result.notes[0], /decimal/);
});
test("checkPack checks every problem", () => {
  const results = K.checkPack({ problem: [RIGHT, { ...RIGHT, id: "p2", answer: "3" }] });
  assert.deepEqual(results.map((r) => r.ok), [true, false]);
});

test("judge applies the same answer rules to a value worked out anywhere", () => {
  assert.ok(K.judge(15).value.eq(15));
  assert.match(K.judge(1.5).error, /exact/);
  assert.match(K.judge(undefined).error, /return/);
});


test("the worked example's answer is checked like every problem's", () => {
  const pack = { example: { answer: "1", check: "return F(2, 5).add(F(3, 5));" }, problem: [RIGHT] };
  assert.deepEqual(K.checkPack(pack).map((r) => [r.id, r.ok]), [["example", true], ["p1", true]]);
  const wrong = { example: { answer: "5/10", check: "return F(2, 5).add(F(3, 5));" }, problem: [RIGHT] };
  assert.ok(!K.checkPack(wrong)[0].ok);
});

// A trap works out the answer a student with the gap would give, so the teacher knows the problem can show the gap.
const TRAPPED = { ...RIGHT, trap: "return F(3 + 4, 5 + 5);" };
test("a trap that gives a different answer passes, and the result says what the gap gives", () => {
  const result = ok(TRAPPED);
  assert.ok(result.ok, result.notes.join(" "));
  assert.equal(result.trap, "7/10");
});
test("a trap that gives the right answer is refused: the problem would not show the gap", () => {
  const result = ok({ ...TRAPPED, trap: "return F(3, 5).add(F(4, 5));" });
  assert.ok(!result.ok);
  assert.match(result.notes.join(" "), /trap gives the right answer/);
});
test("a trap has to work the wrong answer out, not write it down", () => {
  const result = ok({ ...TRAPPED, trap: "return F(7, 10);" });
  assert.ok(!result.ok);
  assert.match(result.notes.join(" "), /trap only writes/);
});
test("a trap that cannot run is reported", () => {
  const result = ok({ ...TRAPPED, trap: "return F(1, 2 - 2);" });
  assert.ok(!result.ok);
  assert.match(result.notes.join(" "), /trap could not be used.*zero/);
});
test("a trap answer is shown in the problem's form when it can be, and plainly when it cannot", () => {
  assert.equal(ok({ id: "p1", level: "practice", answer: "2.5", show_as: "money", check: "return F(5, 2);", trap: "return F(5, 2).add(1);" }).trap, "$3.50");
  assert.equal(ok({ id: "p1", level: "practice", answer: "2", show_as: "integer", check: "return F(8, 4);", trap: "return F(8 + 1, 4);" }).trap, "9/4");
});
test("a problem without a trap reports none", () => assert.equal(ok(RIGHT).trap, undefined));

/* ---------- problems no program can check ---------- */

const OPEN = { id: "p9", level: "stretch", open: true };
test("an open problem has nothing to work out, so it is not a failure and is marked as open", () => {
  const result = K.checkProblem(OPEN);
  assert.equal(result.ok, true);
  assert.equal(result.open, true);
  assert.deepEqual(result.notes, []);
});
test("a pack's checked problems are still checked beside an open one", () => {
  const results = K.checkPack({ problem: [RIGHT, OPEN, { ...RIGHT, id: "p3", answer: "9" }] });
  assert.deepEqual(results.map((r) => [r.id, r.ok, Boolean(r.open)]), [["p1", true, false], ["p9", true, true], ["p3", false, false]]);
});
test("a pack that says it has no worked example has none to check", () => {
  assert.deepEqual(K.checkPack({ example: false, problem: [RIGHT] }).map((r) => r.id), ["p1"]);
});

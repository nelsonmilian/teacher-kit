// What a mistake leads to is printed on the key beside the answer, "the gap gives 15%". Whichever engine works the
// checks out, it is written the way the pack states the answer: a percent beside a percent, money beside money in its
// own currency, a mixed number beside a mixed number, with the answer's commas and its degree sign. A pack moved from
// JavaScript to the kit's math language therefore prints the same key.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { loadMathEngineWasm, reportToKitResults } from "../../src/math_engine.mjs";
const K = createRequire(import.meta.url)("../core.js");
const wasm = await loadMathEngineWasm();
// What a result says its traps give: one trap written bare is said alone, and several as a list.
const gaps = (result) => result.traps ?? [result.trap];

// [the stated answer, its value, show_as]
const stated = [["25%", "1/4"], ["33 1/3%", "1/3"], ["$2.10", "21/10"], ["$35", "35"], ["47¢", "47"], ["€2.10", "21/10"], ["£3.50", "7/2"], ["2.50 €", "5/2"],
  ["4 1/4", "17/4"], ["0.75", "3/4"], ["4.0", "4"], ["3/4", "3/4"], ["3", "3"], ["70°", "70"], ["15,000", "15000"], ["15000", "15000"], ["1,250.5", "2501/2"],
  ["25%", "1/4", "percent"], ["0.75", "3/4", "decimal"], ["2.10", "21/10", "money"], ["4 1/4", "17/4", "mixed"], ["72°", "72", "integer"]];
const wrongs = ["1/5", "4", "127/20", "33/8", "1/3", "110", "1262", "12620", "-1/2", "1/8", "5/2", "0"];

function both(answer, value, show_as, wrong) {
  const [a, b] = value.split("/"), [c, d] = wrong.split("/");
  const item = { id: "p", form: "direct", text: { en: "Find it from {given.a}, {given.b}, {given.c} and {given.d}." }, answer,
    given: { a: Number(a), b: Number(b || 1), c: Number(c), d: Number(d || 1) } };
  if (show_as) item.show_as = show_as;
  const js = K.checkPack({ langs: ["en"], problem: [{ ...item, check: "return F(given.a, given.b);", trap: "return F(given.c, given.d);" }] })[0];
  const pack = { checker: "dsl", langs: ["en"], problem: [{ ...item, check: "given.a / given.b", trap: "given.c / given.d" }] };
  const report = wasm.checkPackJson(pack);
  return { js, dsl: reportToKitResults(report, pack)[0], alone: reportToKitResults(report)[0] };
}

test("a trap's wrong answer is written like the stated answer, the same by either engine", () => {
  let tried = 0;
  for (const [answer, value, show_as] of stated) {
    for (const wrong of wrongs) {
      if (wrong === value) continue;
      const { js, dsl } = both(answer, value, show_as, wrong), where = `${answer}${show_as ? " as " + show_as : ""}, a trap that gives ${wrong}`;
      assert.equal(dsl.ok, js.ok, `${where}: ${JSON.stringify([js.notes, dsl.notes])}`);
      // Thirds of a dollar are no amount of money, and both engines say so.
      if (!js.ok) { assert.match(dsl.notes.join(" "), /money|does not end/, where); continue; }
      assert.deepEqual(gaps(dsl), gaps(js), where);
      tried += 1;
    }
  }
  assert.ok(tried > 220, `${tried} pairs compared`);
});

test("the Rust engine's own report writes a percent, money, a mixed number and a decimal like the answer", () => {
  // Without the pack at hand (a tool that reads the report alone), the engine's writing stands.
  for (const [answer, value, wrong, written] of [["75%", "3/4", "3/20", "15%"], ["$2.10", "21/10", "127/20", "$6.35"], ["4 1/4", "17/4", "33/8", "4 1/8"],
      ["0.75", "3/4", "1/8", "0.125"], ["3/4", "3/4", "1/8", "1/8"]]) {
    assert.deepEqual(gaps(both(answer, value, undefined, wrong).alone), [written], answer);
  }
});

test("a list a trap gives is written item by item like the stated list", () => {
  const item = { id: "p", form: "direct", text: { en: "Halve {given.a} and {given.b}, then give both as decimals." }, answer: "0.5, 1.5", given: { a: 1, b: 3 } };
  const js = K.checkPack({ langs: ["en"], problem: [{ ...item, check: "return [F(given.a, 2), F(given.b, 2)];", trap: "return [F(given.a).mul(2), F(given.b).mul(2).add(F(1, 2))];" }] })[0];
  const pack = { checker: "dsl", langs: ["en"], problem: [{ ...item, check: "[given.a / 2, given.b / 2]", trap: "[given.a * 2, given.b * 2 + 1 / 2]" }] };
  const dsl = reportToKitResults(wasm.checkPackJson(pack), pack)[0];
  assert.ok(js.ok && dsl.ok, JSON.stringify([js.notes, dsl.notes]));
  assert.deepEqual(gaps(dsl), gaps(js));
  assert.deepEqual(gaps(dsl), ["2, 6.5"]);
});

test("the facts a check takes as known are said beside the answer by either engine", () => {
  const item = { id: "p", form: "direct", text: { en: "Two angles of a triangle are {given.a}° and {given.b}°. What is the third?" }, answer: "70°", given: { a: 50, b: 60 } };
  const js = K.checkPack({ langs: ["en"], problem: [{ ...item, check: 'return known(180, "degrees in a triangle") - given.a - given.b;' }] })[0];
  const pack = { checker: "dsl", langs: ["en"], problem: [{ ...item, check: 'known(180, "degrees in a triangle") - given.a - given.b' }] };
  const dsl = reportToKitResults(wasm.checkPackJson(pack), pack)[0];
  assert.ok(js.ok && dsl.ok, JSON.stringify([js.notes, dsl.notes]));
  assert.deepEqual(dsl.known, ["180 (degrees in a triangle)"]);
  assert.deepEqual(dsl.known, js.known);
});

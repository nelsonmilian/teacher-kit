// What a mistake leads to is printed on the key beside the answer, "the gap gives 15%". The math engine works the
// checks out, and the page writes what a trap gives the way the pack states the answer: a percent beside a percent,
// money beside money in its own currency, a mixed number beside a mixed number, with the answer's commas and its
// degree sign. A pack moved from JavaScript to the kit's math language therefore prints the same key.
import { test } from "node:test";
import assert from "node:assert/strict";
import { loadMathEngineWasm, reportToKitResults } from "../../src/math_engine.mjs";
const wasm = await loadMathEngineWasm();
// What a result says its traps give: one trap written bare is said alone, and several as a list.
const gaps = (result) => result.traps ?? [result.trap];

const wrongs = ["1/5", "4", "127/20", "33/8", "1/3", "110", "1262", "12620", "-1/2", "1/8", "5/2", "0"];
// [the stated answer, its value, show_as, what the key writes for each of the wrong values above in turn]: "=" where
// the wrong value is the answer itself, and null where the pack is refused.
const stated = [
  ["25%", "1/4", undefined, ["20%", "400%", "635%", "412.5%", "33 1/3%", "11,000%", "126,200%", "1,262,000%", "-50%", "12.5%", "250%", "0%"]],
  ["33 1/3%", "1/3", undefined, ["20%", "400%", "635%", "412.5%", "=", "11,000%", "126,200%", "1,262,000%", "-50%", "12.5%", "250%", "0%"]],
  ["$2.10", "21/10", undefined, ["$0.20", "$4.00", "$6.35", "$4.125", "1/3", "$110.00", "$1,262.00", "$12,620.00", "-$0.50", "$0.125", "$2.50", "$0.00"]],
  ["$35", "35", undefined, ["$0.20", "$4", "$6.35", "$4.125", "1/3", "$110", "$1,262", "$12,620", "-$0.50", "$0.125", "$2.50", "$0"]],
  ["47¢", "47", undefined, ["0.2¢", "4¢", "6.35¢", "4.125¢", "1/3", "110¢", "1,262¢", "12,620¢", "-0.5¢", "0.125¢", "2.5¢", "0¢"]],
  ["€2.10", "21/10", undefined, ["€0.20", "€4.00", "€6.35", "€4.125", "1/3", "€110.00", "€1,262.00", "€12,620.00", "-€0.50", "€0.125", "€2.50", "€0.00"]],
  ["£3.50", "7/2", undefined, ["£0.20", "£4.00", "£6.35", "£4.125", "1/3", "£110.00", "£1,262.00", "£12,620.00", "-£0.50", "£0.125", "£2.50", "£0.00"]],
  ["2.50 €", "5/2", undefined, ["0.20 €", "4.00 €", "6.35 €", "4.125 €", "1/3", "110.00 €", "1,262.00 €", "12,620.00 €", "-0.50 €", "0.125 €", "=", "0.00 €"]],
  ["4 1/4", "17/4", undefined, ["1/5", "4", "6 7/20", "4 1/8", "1/3", "110", "1262", "12,620", "-1/2", "1/8", "2 1/2", "0"]],
  ["0.75", "3/4", undefined, ["0.2", "4", "6.35", "4.125", "1/3", "110", "1262", "12,620", "-0.5", "0.125", "2.5", "0"]],
  ["4.0", "4", undefined, ["0.2", "=", "6.35", "4.125", "1/3", "110", "1262", "12,620", "-0.5", "0.125", "2.5", "0"]],
  ["3/4", "3/4", undefined, ["1/5", "4", "127/20", "33/8", "1/3", "110", "1262", "12,620", "-1/2", "1/8", "5/2", "0"]],
  ["3", "3", undefined, ["1/5", "4", "127/20", "33/8", "1/3", "110", "1262", "12,620", "-1/2", "1/8", "5/2", "0"]],
  ["70°", "70", undefined, ["1/5°", "4°", "127/20°", "33/8°", "1/3°", "110°", "1262°", "12,620°", "-1/2°", "1/8°", "5/2°", "0°"]],
  ["15,000", "15000", undefined, ["1/5", "4", "127/20", "33/8", "1/3", "110", "1,262", "12,620", "-1/2", "1/8", "5/2", "0"]],
  ["15000", "15000", undefined, ["1/5", "4", "127/20", "33/8", "1/3", "110", "1262", "12,620", "-1/2", "1/8", "5/2", "0"]],
  ["1,250.5", "2501/2", undefined, ["0.2", "4", "6.35", "4.125", "1/3", "110", "1,262", "12,620", "-0.5", "0.125", "2.5", "0"]],
  ["25%", "1/4", "percent", ["20%", "400%", "635%", "412.5%", "33 1/3%", "11,000%", "126,200%", "1,262,000%", "-50%", "12.5%", "250%", "0%"]],
  ["0.75", "3/4", "decimal", ["0.2", "4", "6.35", "4.125", "1/3", "110", "1262", "12,620", "-0.5", "0.125", "2.5", "0"]],
  // Thirds of a dollar are no amount of money, and an answer shown as money that the check gives in thirds is refused.
  ["2.10", "21/10", "money", [null, null, null, null, null, null, null, null, null, null, null, null]],
  ["4 1/4", "17/4", "mixed", ["1/5", "4", "6 7/20", "4 1/8", "1/3", "110", "1262", "12,620", "-1/2", "1/8", "2 1/2", "0"]],
  ["72°", "72", "integer", ["1/5", "4°", "127/20", "33/8", "1/3", "110°", "1262°", "12,620°", "-1/2", "1/8", "5/2", "0°"]],
];

function checked(answer, value, show_as, wrong) {
  const [a, b] = value.split("/"), [c, d] = wrong.split("/");
  const item = { id: "p", form: "direct", text: { en: "Find it from {given.a}, {given.b}, {given.c} and {given.d}." }, answer,
    given: { a: Number(a), b: Number(b || 1), c: Number(c), d: Number(d || 1) } };
  if (show_as) item.show_as = show_as;
  const pack = { checker: "dsl", langs: ["en"], problem: [{ ...item, check: "given.a / given.b", trap: "given.c / given.d" }] };
  const report = wasm.checkPackJson(pack);
  return { dsl: reportToKitResults(report, pack)[0], alone: reportToKitResults(report)[0] };
}

test("a trap's wrong answer is written like the stated answer", () => {
  let tried = 0;
  for (const [answer, value, show_as, written] of stated) {
    wrongs.forEach((wrong, at) => {
      if (written[at] === "=") return;
      const { dsl } = checked(answer, value, show_as, wrong), where = `${answer}${show_as ? " as " + show_as : ""}, a trap that gives ${wrong}`;
      assert.equal(dsl.ok, written[at] !== null, `${where}: ${JSON.stringify(dsl.notes)}`);
      if (!dsl.ok) { assert.match(dsl.notes.join(" "), /money|does not end/, where); return; }
      assert.deepEqual(gaps(dsl), [written[at]], where);
      tried += 1;
    });
  }
  assert.ok(tried > 220, `${tried} pairs compared`);
});

test("the Rust engine's own report writes a percent, money, a mixed number and a decimal like the answer", () => {
  // Without the pack at hand (a tool that reads the report alone), the engine's writing stands.
  for (const [answer, value, wrong, written] of [["75%", "3/4", "3/20", "15%"], ["$2.10", "21/10", "127/20", "$6.35"], ["4 1/4", "17/4", "33/8", "4 1/8"],
      ["0.75", "3/4", "1/8", "0.125"], ["3/4", "3/4", "1/8", "1/8"]]) {
    assert.deepEqual(gaps(checked(answer, value, undefined, wrong).alone), [written], answer);
  }
});

test("a list a trap gives is written item by item like the stated list", () => {
  const item = { id: "p", form: "direct", text: { en: "Halve {given.a} and {given.b}, then give both as decimals." }, answer: "0.5, 1.5", given: { a: 1, b: 3 } };
  const pack = { checker: "dsl", langs: ["en"], problem: [{ ...item, check: "[given.a / 2, given.b / 2]", trap: "[given.a * 2, given.b * 2 + 1 / 2]" }] };
  const dsl = reportToKitResults(wasm.checkPackJson(pack), pack)[0];
  assert.ok(dsl.ok, JSON.stringify(dsl.notes));
  assert.deepEqual(gaps(dsl), ["2, 6.5"]);
});

test("the facts a check takes as known are said beside the answer", () => {
  const item = { id: "p", form: "direct", text: { en: "Two angles of a triangle are {given.a}° and {given.b}°. What is the third?" }, answer: "70°", given: { a: 50, b: 60 } };
  const pack = { checker: "dsl", langs: ["en"], problem: [{ ...item, check: 'known(180, "degrees in a triangle") - given.a - given.b' }] };
  const dsl = reportToKitResults(wasm.checkPackJson(pack), pack)[0];
  assert.ok(dsl.ok, JSON.stringify(dsl.notes));
  assert.deepEqual(dsl.known, ["180 (degrees in a triangle)"]);
});

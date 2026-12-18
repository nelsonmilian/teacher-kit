// Each skill has a correct control and a plausible misconception.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { loadMathEngineWasm, reportToKitResults } from "../../src/math_engine.mjs";
const K = createRequire(import.meta.url)("../core.js");
const wasm = await loadMathEngineWasm();
// The results the Rust engine gives a pack, as the page reads them.
const checked = pack => reportToKitResults(wasm.checkPackJson(JSON.stringify(pack)), pack);

function grades(item, attempts, options) {
  return attempts.map(text => K.typedFits(item, text, options));
}

test("explicit money and angle marks agree with the answer, even within a range", () => {
  for (const [answer, wrong] of [["47¢", "$47"], ["$47", "47¢"], ["47°", "$47"], ["47", "47°"], ["47 €", "£47"]]) {
    for (const within of [undefined, "0.1"]) {
      assert.deepEqual(grades({ answer, within }, [answer, "47", wrong, "$47°", "48"]), [true, true, false, false, false]);
    }
  }
  assert.deepEqual(grades({ answer: "$1.25, $2.50" }, ["1.25, 2.5", "1.25¢, $2.50"]), [true, false]);
  assert.deepEqual(grades({ answer: "0.4" }, ["40%", "2/5", "$0.4"]), [true, true, false]);
});

test("range comparisons are exact, ordered, and use one tolerance per item", () => {
  const pair = { answer: "0.33, 0.67", within: ["0.005", "0.01"] };
  assert.deepEqual(grades(pair, ["0.33, 0.67", "1/3, 2/3", ".335, .66", ".336, .66", ".33, .681",
    ".67, .33", ".33", ".33, .67, 0", ".33, $0.67", "1/0, .67"]),
    [true, true, true, false, false, false, false, false, false, false]);
  assert.deepEqual(grades({answer: "2, 4"}, ["2,4", "2, 8/2", "4, 2"]), [true, true, false]);
});

test("a set keeps every distinct answer and a list keeps its order", () => {
  const item = { id: "roots", text: {en: "Solve x² = 3x."}, answer: "0, 3", check: "P(1, -3, 0).roots()" };
  const result = checked({ checker: "dsl", langs: ["en"], problem: [item] })[0];
  assert.ok(result.ok);
  const attempts = ["0, 3", "3, 0", "0, 0", "3", "3, 0, 3"];
  for (const options of [{result}, {result: {worked: {kind: "set"}}}]) {
    assert.deepEqual(grades(item, attempts, options), [true, true, false, false, false]);
  }
  assert.deepEqual(grades({...item, response: {kind: "set"}}, attempts), [true, true, false, false, false]);
  assert.deepEqual(grades({...item, response: {kind: "list"}}, attempts, {result}), [true, false, false, false, false]);
  assert.deepEqual(grades({answer: "(0, 3)"}, ["(3, 0)", "(0,3)"]), [false, true]);
});

test("select-all responses allow different orders while keeping duplicates and omissions wrong", () => {
  const item = {answer: "3, 6, 9", choices: ["3", "4", "6", "9"]};
  assert.deepEqual(grades(item, ["A, C, D", "dca", "9, 3, 6", "A C", "ACA", "D C A D", "ABD"]),
    [true, true, true, false, false, false, false]);
});

test("use the displayed language for typing, and the pack's source language for the key", () => {
  const es = {language: "es", sourceLanguage: "es", numbers: {es: {decimal: ","}}};
  assert.deepEqual(grades({answer: "12.500"}, ["12.500", "12500", "25/2", "12,5"], es), [true, true, false, false]);
  assert.deepEqual(grades({answer: "1,25; 3,75"}, ["1,25; 3,75", "5/4; 15/4", "3,75; 1,25"], es), [true, true, false]);
  assert.deepEqual(grades({answer: "3,75 €", within: "0,01"}, ["3,76 €", "3,76 £", "3,77 €"], es), [true, false, false]);
  assert.deepEqual(grades({answer: "12,500"}, ["12.500", "12500", "25/2"], {...es, sourceLanguage: "en"}), [true, true, false]);
  const ar = {language: "ar", numbers: {ar: {decimal: "٫", thousands: "٬", digits: "٠١٢٣٤٥٦٧٨٩"}}};
  assert.deepEqual(grades({answer: "١٬٢٣٤٫٥"}, ["١٢٣٤٫٥", "1234.5", "١٢٫٣"], ar), [true, true, false]);
});

test("value, requested form, and wrong answer lead to different feedback", () => {
  const decimal = {answer: "0.4", show_as: "decimal", response: {kind: "decimal"}};
  const reduced = {answer: "3/5", response: {kind: "fraction", simplified: true}};
  const twelfths = {answer: "9/12", response: {kind: "fraction", denominator: 12}};
  assert.deepEqual([".4", "2/5", "40%", "3/5"].map(x => K.gradeTyped(decimal, x)), ["right", "decimal", "decimal", "notYet"]);
  assert.deepEqual(["3/5", "6/10", "0.6", "3/6"].map(x => K.gradeTyped(reduced, x)), ["right", "simplify", "fraction", "notYet"]);
  assert.deepEqual(["9/12", "3/4", "6/8", "2/4"].map(x => K.gradeTyped(twelfths, x)), ["right", "denominator", "denominator", "notYet"]);
  assert.deepEqual(grades(reduced, ["\\frac{3}{5}", "\\frac{6}{10}", "3 / 5"]), [true, false, true]);
  assert.deepEqual(grades({...decimal, response: undefined}, ["2/5", "40%"]), [true, true]);
  assert.equal(K.typedFits(reduced, "6/10"), false);
  assert.equal(K.typedFits({answer: "7/5", show_as: "mixed"}, "1.4"), true);
});

test("the checker catches a key that conflicts with the requested response or an explicit unit", () => {
  function check(answer, response, text = "Find 25 + 22.") {
    return checked({checker: "dsl", langs: ["en"], problem: [{id: "test", text: {en: text}, answer, ...(response ? {response} : {}), check: "25 + 22"}]})[0];
  }
  assert.equal(check("47.0", {kind: "decimal"}).ok, true);
  const plain = check("47", {kind: "decimal"});
  assert.equal(plain.ok, false);
  assert.match(plain.notes.join(" "), /Write the key in the requested response form/);
  assert.equal(check("47", {kind: "unknown"}).ok, false);
  for (const [text, good, bad] of [
    ["How many cents are 25 cents and 22 cents?", "47¢", "$47"],
    ["How many dollars are 25 dollars and 22 dollars?", "$47", "47¢"],
    ["An angle measures 25 degrees plus 22 degrees. What is its measure?", "47°", "$47"],
  ]) {
    const ok = r => r.ok && !r.doubts?.length;
    assert.equal(ok(check(good, undefined, text)), true);
    assert.equal(ok(check(bad, undefined, text)), false);
  }
});

test("a checked Fraction records its denominator for the student, with no inspection of the code", () => {
  const problem = { id: "q", answer: "9/12", text: {en: "Write 3/4 in twelfths."},
    check: "Fraction(3, 4).over(12)" };
  const [result] = checked({checker: "dsl", langs: ["en"], problem: [problem]});
  assert.ok(result.ok);
  const options = {result: JSON.parse(JSON.stringify(result))};
  assert.deepEqual(grades(problem, ["9/12", "3/4", "0.75", "3/12"], options), [true, false, false, false]);
  assert.equal(K.gradeTyped(problem, "3/4", options), "denominator");
});

test("sets with braces and equivalent numeric spellings preserve their type", () => {
  assert.deepEqual(grades({answer: "{2, 3}", response: {kind: "set"}}, ["3, 2", "{3, 2}", "{2, 2}"]), [true, true, false]);
  assert.deepEqual(grades({answer: "1, 2", response: {kind: "set"}}, ["{1,2}", "2, 1.0", "2, 2"]), [true, true, false]);
  assert.deepEqual(grades({answer: "∅", response: {kind: "set"}}, ["", "{}", "∅", "0", "no solution"]), [false, true, true, false, true]);
});

test("a conflicting mark is not a second correct option and cannot be silently substituted", () => {
  const item = { id: "q", answer: "47¢", text: {en: "How many cents are 25 cents and 22 cents?"},
    check: "25 + 22", choices: ["47¢", "$47", "48¢"] };
  assert.equal(checked({checker: "dsl", langs: ["en"], problem: [item]})[0].ok, true);
  assert.deepEqual(grades(item, ["A","B","C","$47"]), [true,false,false,false]);
  assert.equal(checked({checker: "dsl", langs: ["en"], problem: [{...item,choices:["$47","48¢"]}]})[0].ok, false);
});

test("a requested response must be well formed even for invalid numeric input", () => {
  for (const bad of [{answer: "1/0", response: {kind: "fraction"}}, {answer: "3/4", response: {kind: "fraction", denominator: -1}},
                     {answer: "2, 2", response: {kind: "set"}, check: "[1 + 1, 1 + 1]"}]) {
    const out = checked({checker: "dsl", langs: ["en"], problem: [{id: "a", text: {en: "Use 1, 2 and 3."}, check: "1 + 2", ...bad}]});
    assert.equal(out[0].ok, false);
  }
});

test("braces keep the unit of each member and never hide a dollar sign", () => {
  const item = {answer: "{47¢, 3¢}", response: {kind: "set"}};
  assert.deepEqual(grades(item, ["{3¢, 47¢}", "\\{3, 47\\}", "{$47, 3¢}", "{3, $47}"]), [true, true, false, false]);
  assert.equal(K.typedFits({answer: "2, 3", response: {kind: "set"}}, "{$2, 3}"), false);
});

test("language-specific keys use their own punctuation even when the pack opens in English", () => {
  const item = {answer: {en: "12,500", es: "12.500"}};
  const options = {language: "es", sourceLanguage: "en", numbers: {es: {decimal: ","}}};
  assert.deepEqual(grades(K.inLanguage(item, "es"), ["12.500", "12500", "25/2"], options), [true, true, false]);
});

test("a pair of roots can be typed with a single plus-minus sign", () => {
  const set = {response: {kind: "set"}, show_as: "math"};
  assert.deepEqual(grades({...set, answer: "-3, 3"}, ["±3", "\\pm 3", "±4", "±3, 3", "3"]), [true, true, false, false, false]);
  assert.deepEqual(grades({...set, answer: "±√2"}, ["-√2, √2", "\\pm\\sqrt{2}", "√2"]), [true, true, false]);
  assert.deepEqual(grades({...set, answer: "∅"}, ["\\varnothing{}", "\\emptyset{}", "{}", "0", "{0}"]), [true, true, true, false, false]);
  assert.equal(K.typedFits({answer: "-3, 3", response: {kind:"list"}}, "±3"), false);
});

test("matching a set assigns explicit units before bare numbers and keeps exact multiplicity", () => {
  const cash = {answer: "$47, 47¢", response: {kind: "set"}};
  assert.deepEqual(grades(cash, ["47, $47", "$47, 47", "47¢, $47", "$47, $47", "4700%, $47", "47, 47"]),
    [true, true, true, false, false, false]);
  const values = Array.from({length: 100}, (_, i) => i + 1);
  const item = {answer: values.join(", "), response: {kind: "set"}};
  const reverse = values.reverse().map(x => (2 * x) + "/2");
  assert.deepEqual(grades(item, [reverse.join(", "), [...reverse.slice(1), "2"].join(", ")]), [true, false]);
});

test("within always compares by position, including a check that usually allows either order", () => {
  const q = {answer: "0.33, 0.67", within: "0.005"};
  assert.deepEqual(grades(q, ["1/3, 2/3", "2/3, 1/3", "1/3, 1/2"], {result: {anyOrder: true}}), [true, false, false]);
});

test("localized numbers in braces have the same magnitude as unbraced answers", () => {
  const es = {language: "es", numbers: {es: {decimal: ","}}};
  for (const answer of ["12,5", "{12,5}", "\\{12,5\\}"]) {
    assert.deepEqual(grades({answer, response: {kind:"set"}}, ["{12,5}", "12,5", "{12.500}", "25/2"], es),
      [true, true, false, true]);
  }
  assert.deepEqual(grades({answer: "{12,5; 1.000}", response: {kind:"set"}},
    ["{1.000; 12,5}", "1000; 25/2", "{1; 12,5}"], es), [true, true, false]);
});

test("one choice that is a sequence keeps its order", () => {
  const q = {answer: "2, 3", choices: ["2, 3", "3, 2", "1, 4"]};
  assert.deepEqual(grades(q, ["A", "2, 3", "3, 2", "B", "C"]), [true, true, false, false, false]);
});

test("a percentage cannot stand in for currency or an angle in the list of choices", () => {
  for (const answer of ["$0.40", "0.4°"]) {
    const q = {id: "q", answer, text: {en:"Take 4 divided by 10."}, check: "4 / 10"};
    const absent = {...q, choices: ["40%", "0.5"]};
    const present = {...q, choices: ["40%", answer, "0.5"]};
    assert.equal(checked({checker: "dsl", langs: ["en"], problem: [absent]})[0].ok, false);
    assert.equal(checked({checker: "dsl", langs: ["en"], problem: [present]})[0].ok, true);
    assert.deepEqual(grades(absent, ["40%", "A"]), [false, false]);
    assert.deepEqual(grades(present, ["40%", "A", "B", "0.4"]), [false, false, true, true]);
  }
});

test("an inherited unit cannot hide a repeated key in a set", () => {
  for (const answer of ["47¢, 47", "47, 47¢"]) {
    const q = {id:"s", text: {en:"Combine 25 and 22."}, answer, response:{kind:"set"}, check:"[25 + 22, 22 + 25]"};
    assert.equal(checked({checker: "dsl", langs: ["en"], problem: [q]})[0].ok, false);
    assert.deepEqual(grades(q, ["47, 47", "47¢, 47"]), [false, false]);
  }
});

test("a number typed with the unit the page prints is that number, and another unit is not", () => {
  const options = { language: "en", sourceLanguage: "en", result: { ok: true } };
  const asks = (answer, unit, more) => ({ answer, unit: { en: unit }, ...more });
  assert.deepEqual(grades(asks("25", "cm"), ["25", "25 cm", "25cm", "25 centimeters", "25 CM", "24 cm", "25 m", "25 sq cm", "25 in"], options),
    [true, true, true, true, true, false, false, false, false]);
  assert.deepEqual(grades(asks("32", "sq cm"), ["32 sq cm", "32 cm²", "32 cm^2", "32 square centimeters", "32 cm", "32 cu cm"], options),
    [true, true, true, true, false, false]);
  assert.deepEqual(grades(asks("3/4", "gal"), ["3/4 gal", "0.75 gallons", "6/8 gal", "3/4 qt", "3 qt"], options),
    [true, true, true, false, false]);
  // The unit asked for is the one taken: an equal amount in another unit is not the answer to "how many grams".
  assert.deepEqual(grades(asks("3250", "g"), ["3,250 g", "3250 grams", "3.25 kg"], options), [true, true, false]);
  assert.deepEqual(grades(asks("4 2/5", "m"), ["4 2/5 m", "22/5 meters", "4 2/5 cm"], options), [true, true, false]);
  assert.deepEqual(grades(asks("5\\pi", "cm", { show_as: "math" }), ["5π", "5π cm", "5π m"], options), [true, true, false]);
  // In Spanish the unit is read by its Spanish name.
  assert.deepEqual(grades({ answer: "25", unit: { es: "cm" } }, ["25 cm", "25 centímetros", "25 metros"],
    { language: "es", sourceLanguage: "es", result: { ok: true } }), [true, true, false]);
  // A problem with no unit takes no unit.
  assert.deepEqual(grades({ answer: "25" }, ["25 cm"], options), [false]);
});

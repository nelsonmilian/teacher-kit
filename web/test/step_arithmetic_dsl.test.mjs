// Arithmetic written in the words a student reads, in a problem's solution or in lines given without a page, is worked
// out by the math engine: a sum, a quotient of fractions or a power that comes to another number is asked about, and
// so is a division by zero. A mistake shown on purpose, in quotation marks, and words that only look like a sum are
// left as they are.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { loadMathEngineWasm, reportToKitResults } from "../../src/math_engine.mjs";
const require = createRequire(import.meta.url);
const K = require("../core.js");
const wasm = await loadMathEngineWasm();

// A pack checked as src/check_answers.mjs checks it: its answers by the Rust engine, and what its page draws by the
// code that draws it.
function checked(pack) {
  pack = { checker: "dsl", ...pack };
  const results = reportToKitResults(wasm.checkPackJson(JSON.stringify(pack)), pack);
  return K.withDrawn(results, K.drawnChecks(pack, results));
}
// What the engine asks about in lines given without a page, each one named Line 1, Line 2 and on.
function doubtsFor(lines) {
  const results = checked({ langs: ["en"], lines: lines.map((text, i) => ({ where: `Line ${i + 1}`, text })) });
  const holder = results.find((r) => r.id === "the lines");
  return holder ? holder.doubts : [];
}

test("a quotient of fractions, a mixed number and a signed number are worked out as a class does, and a wrong one is asked about", () => {
  assert.deepEqual(
    doubtsFor([
      "1/2 ÷ 1/4 = 2",
      "2 ÷ 1/2 = 4",
      "2÷1/2 = 4",
      "1/2÷1/4 = 2",
      " \\(\\frac{1}{2} \\div \\frac{1}{4} = 2\\)",
      "2 + 3 = 5",
      "1 1/2 ÷ 3/4 = 2",
      "2 ÷ 1 1/2 = 4/3",
      "-1/2 ÷ 1/4 = -2",
      "2 ÷ (-1/2) = -4",
      "(2 ÷ 1) / 2 = 1",
    ]),
    []
  );

  const doubts = doubtsFor([
    "1/2 ÷ 1/4 = 1/8",
    "2 ÷ 1/2 = 1",
    " \\(\\frac{1}{2} \\div \\frac{1}{4} = \\frac{1}{8}\\)",
    "2 + 3 = 6",
  ]);
  assert.equal(doubts.length, 4);
  assert.match(doubts[0], /Line 1 writes 1\/2 ÷ 1\/4 = 1\/8, where 1\/2 ÷ 1\/4 is 2\./);
  assert.match(doubts[1], /Line 2 writes 2 ÷ 1\/2 = 1, where 2 ÷ 1\/2 is 4\./);
  assert.match(doubts[2], /Line 3 writes 1\/2 ÷ 1\/4 = 1\/8, where 1\/2 ÷ 1\/4 is 2\./);
  assert.match(doubts[3], /Line 4 writes 2 \+ 3 = 6, where 2 \+ 3 is 5\./);
});

test("a division by zero is asked about, and a mistake in quotation marks or words that only look like one are left alone", () => {
  const doubts = doubtsFor([
    "1 ÷ 0 = 0",
    "1 / (3 - 3) = 1",
    " \\(\\frac{1}{0} = 0\\)",
    " \\(\\frac{5}{2 - 2} = 5\\)",
    "0 = 1 ÷ 0",
    "1 ÷ 0 = 2 ÷ 0",
  ]);
  assert.equal(doubts.length, 6);
  assert.match(doubts[0], /Line 1 writes 1 ÷ 0 = 0, where 1 ÷ 0 is undefined \(divides by zero\)\./);
  assert.match(doubts[1], /Line 2 writes 1 \/ \(3 - 3\) = 1, where 1 \/ \(3 - 3\) is undefined \(divides by zero\)\./);
  assert.match(doubts[2], /Line 3 writes 1\/0 = 0, where 1\/0 is undefined \(divides by zero\)\./);
  assert.match(doubts[3], /Line 4 writes 5\/\(2 - 2\) = 5, where 5\/\(2 - 2\) is undefined \(divides by zero\)\./);
  assert.match(doubts[4], /Line 5 writes 0 = 1 ÷ 0, where 1 ÷ 0 is undefined \(divides by zero\)\./);
  assert.match(doubts[5], /1 ÷ 0 is undefined \(divides by zero\) and 2 ÷ 0 is undefined \(divides by zero\)/);

  assert.deepEqual(
    doubtsFor([
      'A student wrote "1 ÷ 0 = 0" and "3² + 4² = 26".',
      "She wrote “\\(\\frac{1}{0} = 0\\)” by mistake.",
      'He claimed "1 / (3 - 3) = 1".',
      "In algebra, 1 / x = 0 has no solution.",
      "1 ÷ 0 = undefined",
      " \\(1 \\div 0 = \\text{undefined}\\)",
      " \\(m = \\frac{4 - 2}{3 - 3}\\)",
      " \\(\\frac{1}{0} = \\infty\\)",
      "10^100000 = 0",
      "Half of 3 + 5 = 4 is not how it goes, 2 times 3 = 6 hundred.",
      " \\(60 \\text{ min} = 1 \\text{ h}\\)",
    ]),
    []
  );
});

test("a square or a cube written with a raised number is worked out, and a unit squared is not one", () => {
  const doubts = doubtsFor([
    "3² + 4² = 26",
    "3^2 + 4^2 = 26",
    "2³ = 6",
    "(1 + 2)² = 10",
    " \\(3² + 4² = 26\\)",
    "-3² = 9",
    "10 = 3²",
    "1 ÷ (2² - 4) = 0",
    "2/3² = 4/9",
    "2/3^2 = 4/9",
  ]);
  assert.equal(doubts.length, 10);
  assert.match(doubts[0], /Line 1 writes 3² \+ 4² = 26, where 3² \+ 4² is 25\./);
  assert.match(doubts[1], /Line 2 writes 3\^2 \+ 4\^2 = 26, where 3\^2 \+ 4\^2 is 25\./);
  assert.match(doubts[2], /Line 3 writes 2³ = 6, where 2³ is 8\./);
  assert.match(doubts[3], /Line 4 writes \(1 \+ 2\)² = 10, where \(1 \+ 2\)² is 9\./);
  assert.match(doubts[4], /Line 5 writes 3² \+ 4² = 26, where 3² \+ 4² is 25\./);
  assert.match(doubts[5], /Line 6 writes -3² = 9, where -3² is -9\./);
  assert.match(doubts[6], /Line 7 writes 10 = 3², where 3² is 9\./);
  assert.match(doubts[7], /1 ÷ \(2² - 4\) is undefined \(divides by zero\)/);
  assert.match(doubts[8], /Line 9 writes 2\/3² = 4\/9, where 2\/3² is 2\/9\./);
  assert.match(doubts[9], /Line 10 writes 2\/3\^2 = 4\/9, where 2\/3\^2 is 2\/9\./);

  assert.deepEqual(
    doubtsFor([
      "3² + 4² = 25",
      "2³ = 8",
      "(-3)² = 9",
      "2 × 3² = 18",
      "(1/2)² = 1/4",
      "2/3² = 2/9",
      "(2/3)² = 4/9",
      "3²/2 = 9/2",
      " \\(2 \\times 15 = 30\\text{ ft}²\\)",
      "3 × 4 = 12 m²",
      "x² + 1 = 5",
      "3²³ = 9",
      "1 m² = 10000 cm²",
    ]),
    []
  );
});

test("a wrong step in a problem's solution is asked about, and the problem is still confirmed", () => {
  const results = checked({
    langs: ["en"],
    problem: [
      {
        id: "p1",
        text: { en: "Find 3 squared plus 4 squared." },
        answer: "25",
        check: "3 * 3 + 4 * 4",
        solution: {
          en: [
            "Square each side: 3² + 4² = 26.",
            "Bad divide: 1 / (3 - 3) = 1.",
            "Right total: 3² + 4² = {}.",
          ],
        },
      },
    ],
  });
  assert.equal(results.length, 1);
  assert.equal(results[0].ok, true);
  assert.equal(results[0].doubts.length, 2);
  assert.match(results[0].doubts[0], /3² \+ 4² = 26, where 3² \+ 4² is 25/);
  assert.match(results[0].doubts[1], /1 \/ \(3 - 3\) = 1, where 1 \/ \(3 - 3\) is undefined \(divides by zero\)/);
});

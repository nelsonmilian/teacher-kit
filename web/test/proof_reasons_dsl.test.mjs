// A two-column proof in a pack is read by the math engine line by line: each line has to follow from a line before it
// by the reason it names. A reason that names another step, a step that does nothing, or a division by zero or by the
// letter is refused. Right algebra, in English or Spanish, is confirmed, and a reason the kit does not know is asked
// about rather than refused or let through.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { loadMathEngineWasm, reportToKitResults } from "../../src/math_engine.mjs";
const require = createRequire(import.meta.url);
const K = require("../core.js");
const wasm = await loadMathEngineWasm();

// One proof problem checked as src/check_answers.mjs checks a pack.
function checkProofPack(proof, prove) {
  const pack = { checker: "dsl", problem: [{ id: "p1", text: { en: "Complete the proof." }, prove, proof }] };
  const worked = reportToKitResults(wasm.checkPackJson(JSON.stringify(pack)), pack);
  const results = K.withDrawn(worked, K.drawnChecks(pack, worked));
  assert.equal(results.length, 1);
  return results[0];
}

test("from 2x = 6 to x = 3 is division: subtraction and the Pythagorean Theorem are refused as its reason", () => {
  for (const [reason, expectOk] of [
    ["Subtraction Property of Equality", false],
    ["Pythagorean Theorem", false],
    ["Division Property of Equality", true],
  ]) {
    const proof = [["2x = 6", "Given"], ["x = 3", reason]];
    const res = checkProofPack(proof, "x = 3");
    assert.equal(res.ok, expectOk, `${reason}: ${JSON.stringify(res)}`);
    assert.equal(res.notes.length === 0, expectOk, `${reason}: ${JSON.stringify(res)}`);
    assert.deepEqual(res.doubts, [], `${reason} should not fall back to an unknown-reason doubt`);
  }
});

test("a reason that names another step, a step that does nothing, and a division by zero or by the letter are refused", () => {
  const rejectedCases = [
    [["2x + 3 = 11", "Given"], ["2x = 8", "Division Property of Equality"]],
    [["2x + 3 = 11", "Given"], ["2x = 8", "Multiplication Property of Equality"]],
    [["2x + 3 = 11", "Given"], ["x = 4", "Division Property of Equality"]],
    [["2x + 3 = 11", "Given"], ["x = 4", "Subtraction Property of Equality"]],
    [["2x = 6", "Given"], ["x = 3", "Addition Property of Equality"]],
    [["2x = 6", "Given"], ["x = 3", "Symmetric Property of Equality"]],
    [["2x = 6", "Given"], ["x = 3", "Transitive Property of Equality"]],
    [["2x = 6", "Given"], ["x = 3", "Substitution"]],
    [["2x = 6", "Given"], ["x = 3", "Distributive Property"]],
    [["2x = 6", "Given"], ["x = 3", "Simplify"]],
    [["2x = 6", "Given"], ["x = 3", "Combine like terms"]],
    [["2x = 6", "Given"], ["x = 3", "Definition of congruence"]],
    [["2x = 6", "Given"], ["x = 3", "Propiedad de la resta"]],
    [["2x = 6", "Dado"], ["x = 3", "Teorema de Pitágoras"]],
    [["2x = 6", "Given"], ["2x = 6", "Division Property of Equality"]],
    [["2x = 6", "Given"], ["2x = 6", "Subtraction Property of Equality"]],
    [["2(x + 1) = 6", "Given"], ["2x + 2 = 6", "Division Property of Equality"]],
    [["2(x + 1) = 6", "Given"], ["2x + 2 = 6", "Subtraction Property of Equality"]],
    [["2x = 6", "Given"], ["0 = 0", "Multiplication Property of Equality"]],
    [["2x^2 = 6x", "Given"], ["2x = 6", "Division Property of Equality"]],
    [["2x = 6", "Given"], ["x = 3", "Division Property of Equality (by 0)"]],
    [["2x = 6", "Given"], ["x = 3", "Division Property of Equality (by 3)"]],
    [["2x = 6", "Given"], ["x = 3", "Division Property of Equality (by x)"]],
    [["2x = 6", "Given"], ["x = 3", "Division Property of Equality (by 2x)"]],
    [["2x = 6", "Given"], ["x = 3", "Division Property of Equality (by 2 / 3)"]],
    [["2x = 6", "Given"], ["x = 3", "Multiplication Property of Equality (by 0)"]],
    [["a + b = c", "Pythagorean Theorem"]],
  ];
  for (const proof of rejectedCases) {
    const prove = proof[proof.length - 1][0];
    const res = checkProofPack(proof, prove);
    assert.equal(res.ok, false, `expected rejection for ${JSON.stringify(proof)}`);
    assert.ok(res.notes.length > 0, `expected note for ${JSON.stringify(proof)}`);
    assert.deepEqual(res.doubts, [], `unexpected doubt for ${JSON.stringify(proof)}`);
  }
});

test("right algebra, letters on both sides, numbers below zero and geometry reasons are confirmed, and an unknown reason is asked about", () => {
  const validCases = [
    ["x = 4", [["3x - 2 = x + 6", "Given"], ["2x - 2 = 6", "Subtraction Property of Equality"], ["2x = 8", "Addition Property of Equality"], ["x = 4", "Division Property of Equality"]]],
    ["x = -3", [["-2x + 4 = 10", "Given"], ["-2x = 6", "Subtraction Property of Equality"], ["x = -3", "Division Property of Equality"]]],
    ["x = -5", [["-x = 5", "Given"], ["x = -5", "Multiplication Property of Equality"]]],
    ["x = 4", [["2x + 3 = 11", "Given"], ["2x = 8", "Addition Property of Equality"], ["x = 4", "Multiplication Property of Equality"]]],
    ["x = 0", [["2x = 0", "Given"], ["x = 0", "Division Property of Equality"]]],
    ["x = 2", [["2(x + 3) = 10", "Given"], ["2x + 6 = 10", "Distributive Property"], ["2x = 4", "Subtraction Property of Equality"], ["x = 2", "Division Property of Equality"], ["2 = x", "Symmetric Property of Equality"]]],
    ["AB = EF", [["AB = CD", "Given"], ["CD = EF", "Given"], ["AB = EF", "Transitive Property of Equality"]]],
    ["AB + EF = CD + GH", [["AB = CD", "Given"], ["EF = GH", "Given"], ["AB + EF = CD + GH", "Addition Property of Equality"]]],
    ["m∠1 = m∠2", [["∠1 ≅ ∠2", "Given"], ["m∠1 = m∠2", "Definition of congruent angles"]]],
    ["x = 3", [["2x = 6", "Dado"], ["x = 3", "Propiedad de la división"]]],
    ["∠1 ≅ ∠3", [["m∠1 + m∠2 = 180", "Linear pair"], ["m∠2 + m∠3 = 180", "Linear pair"], ["m∠1 + m∠2 = m∠2 + m∠3", "Substitution"], ["m∠1 = m∠3", "Subtraction property of equality"]]],
    ["\\(\\overline{AC} \\cong \\overline{DF}\\)", [["AB = DE", "Given"], ["BC = EF", "Given"], ["∠B = ∠E", "Given"], ["△ABC ≅ △DEF", "SAS"], ["AC = DF", "CPCTC"]]],
  ];
  for (const [prove, proof] of validCases) {
    const res = checkProofPack(proof, prove);
    assert.equal(res.ok, true, `${prove}: ${JSON.stringify(res)}`);
    assert.deepEqual(res.notes, []);
    assert.deepEqual(res.doubts, []);
  }

  // Pythagorean geometry statements remain subject to manual review rather than hard-coded acceptance.
  const pythGeom = checkProofPack(
    [["a^2 + b^2 = c^2", "Pythagorean Theorem"], ["a = 3", "Given"], ["b = 4", "Given"], ["25 = c^2", "Substitution"]],
    "c^2 = 25",
  );
  assert.equal(pythGeom.ok, true);
  assert.deepEqual(pythGeom.notes, []);
  assert.equal(pythGeom.doubts.length, 1);

  const unknown = checkProofPack([["AB = DE", "Because I said so"]], "AB = DE");
  assert.deepEqual(unknown.notes, []);
  assert.equal(unknown.doubts.length, 1);
  assert.ok(unknown.doubts[0].startsWith("The kit does not know the reason on line 1"));
});

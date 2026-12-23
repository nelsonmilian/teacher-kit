// A two-column proof in a pack is read by the math engine line by line: each line has to follow from a line before it
// by the reason it names. A reason that names another step, a step that does nothing, or a division by zero or by the
// letter is refused. Right algebra, in English or Spanish, is confirmed, and a reason the kit does not know is asked
// about rather than refused or let through.
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkDrawn } from "./helpers.mjs";

// One proof problem checked as src/check_answers.mjs checks a pack.
function checkProofPack(proof, prove, extra = {}) {
  const givenText = extra.text ? null : proof
    .filter(([, r]) => /^(given|dado|dato)\b/i.test(String(r)))
    .map(([s]) => String(s));
  const text = extra.text || { en: givenText.length ? `Given ${givenText.join(", ")}.` : "Complete the proof." };
  const results = checkDrawn({ checker: "dsl", problem: [{ id: "p1", ...extra, text, prove, proof }] });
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
    ["x = 4", [["3x - 2 = x + 6", "Given"], ["2x - 2 = 6", "Subtraction Property of Equality"], ["2x = 8", "Addition Property of Equality"], ["x = 4", "Division Property of Equality"]], { text: { en: "Solve 3x - 2 = x + 6." } }],
    ["x = -3", [["-2x + 4 = 10", "Given"], ["-2x = 6", "Subtraction Property of Equality"], ["x = -3", "Division Property of Equality"]], { text: { en: "Solve -2x + 4 = 10." } }],
    ["x = -5", [["-x = 5", "Given"], ["x = -5", "Multiplication Property of Equality"]], { text: { en: "Solve -x = 5." } }],
    ["x = 4", [["2x + 3 = 11", "Given"], ["2x = 8", "Addition Property of Equality"], ["x = 4", "Multiplication Property of Equality"]], { text: { en: "Solve 2x + 3 = 11." } }],
    ["x = 0", [["2x = 0", "Given"], ["x = 0", "Division Property of Equality"]], { text: { en: "Solve 2x = 0." } }],
    ["x = 2", [["2(x + 3) = 10", "Given"], ["2x + 6 = 10", "Distributive Property"], ["2x = 4", "Subtraction Property of Equality"], ["x = 2", "Division Property of Equality"], ["2 = x", "Symmetric Property of Equality"]], { text: { en: "Solve 2(x + 3) = 10." } }],
    ["AB = EF", [["AB = CD", "Given"], ["CD = EF", "Given"], ["AB = EF", "Transitive Property of Equality"]], { text: { en: "Given AB = CD and CD = EF." } }],
    ["AB + EF = CD + GH", [["AB = CD", "Given"], ["EF = GH", "Given"], ["AB + EF = CD + GH", "Addition Property of Equality"]], { text: { en: "Given AB = CD and EF = GH." } }],
    ["m∠1 = m∠2", [["∠1 ≅ ∠2", "Given"], ["m∠1 = m∠2", "Definition of congruent angles"]], { text: { en: "Given ∠1 ≅ ∠2." } }],
    ["x = 3", [["2x = 6", "Dado"], ["x = 3", "Propiedad de la división"]], { text: { en: "Dado 2x = 6." } }],
    ["∠1 ≅ ∠3", [["m∠1 + m∠2 = 180", "Linear pair"], ["m∠2 + m∠3 = 180", "Linear pair"], ["m∠1 + m∠2 = m∠2 + m∠3", "Substitution"], ["m∠1 = m∠3", "Subtraction property of equality"]], {
      figure: { geometry: [
        { point: "A", at: [0, 0] }, { point: "B", at: [6, 4] }, { point: "C", at: [0, 4] }, { point: "D", at: [6, 0] }, { point: "O", at: [3, 2] },
        { line: "AB" }, { line: "CD" }, { angle: "AOC", name: "1" }, { angle: "COB", name: "2" }, { angle: "BOD", name: "3" },
      ] },
    }],
    ["\\(\\overline{AC} \\cong \\overline{DF}\\)", [["AB = DE", "Given"], ["BC = EF", "Given"], ["∠B = ∠E", "Given"], ["△ABC ≅ △DEF", "SAS"], ["AC = DF", "CPCTC"]], { text: { en: "Given AB = DE, BC = EF, and ∠B = ∠E." } }],
  ];
  for (const [prove, proof, extra] of validCases) {
    const res = checkProofPack(proof, prove, extra);
    assert.equal(res.ok, true, `${prove}: ${JSON.stringify(res)}`);
    assert.deepEqual(res.notes, []);
    assert.deepEqual(res.doubts, []);
  }

  // Without text/figure, unstated Given and unverified figure facts emit explicit doubts.
  const figureless = checkProofPack(
    [["m∠1 + m∠2 = 180", "Linear pair"], ["m∠2 + m∠3 = 180", "Linear pair"], ["m∠1 + m∠2 = m∠2 + m∠3", "Substitution"], ["m∠1 = m∠3", "Subtraction property of equality"]],
    "∠1 ≅ ∠3",
  );
  assert.equal(figureless.ok, true);
  assert.ok(figureless.doubts.some((d) => /figure geometry/.test(d)), JSON.stringify(figureless.doubts));

  // Pythagorean geometry statements remain subject to manual review rather than hard-coded acceptance.
  const pythGeom = checkProofPack(
    [["a^2 + b^2 = c^2", "Pythagorean Theorem"], ["a = 3", "Given"], ["b = 4", "Given"], ["25 = c^2", "Substitution"]],
    "c^2 = 25",
    { text: { en: "Given a = 3 and b = 4." } },
  );
  assert.equal(pythGeom.ok, true);
  assert.deepEqual(pythGeom.notes, []);
  assert.equal(pythGeom.doubts.length, 1);

  const unknown = checkProofPack([["AB = DE", "Because I said so"]], "AB = DE");
  assert.deepEqual(unknown.notes, []);
  assert.equal(unknown.doubts.length, 1);
  assert.ok(unknown.doubts[0].startsWith("The kit does not know the reason on line 1"));
});

test("affirmative premises bind to the actual lines, transversal, segments, and points; negated or unrelated facts ask to look", () => {
  const corrProof = [["\\(m\\angle 1 = m\\angle 5\\)", "Corresponding angles"], ["\\(\\angle 1 \\cong \\angle 5\\)", "Definition of congruent angles"]];
  const validCorr = checkProofPack(corrProof, "\\(\\angle 1 \\cong \\angle 5\\)", {
    text: { en: "Lines j and k are parallel. Line t crosses them, and angle 1 and angle 5 are corresponding angles. Prove angle 1 is congruent to angle 5." },
  });
  assert.equal(validCorr.ok, true);
  assert.deepEqual(validCorr.notes, []);
  assert.deepEqual(validCorr.doubts, []);

  for (const text of [
    "Line t crosses lines j and k, and angle 1 and angle 5 are corresponding angles. Prove angle 1 is congruent to angle 5.",
    "Lines j and k are not parallel. Line t crosses them, and angle 1 and angle 5 are corresponding angles. Prove angle 1 is congruent to angle 5.",
    "Lines u and v are parallel. Line t crosses lines j and k, and angle 1 and angle 5 are corresponding angles. Prove angle 1 is congruent to angle 5.",
    "Lines j and k are parallel. Line t crosses them, and angle 1 and angle 5 are not corresponding angles. Prove angle 1 is congruent to angle 5.",
  ]) {
    const res = checkProofPack(corrProof, "\\(\\angle 1 \\cong \\angle 5\\)", { text: { en: text } });
    assert.equal(res.ok, true, text);
    assert.deepEqual(res.notes, [], text);
    assert.ok(res.doubts.length > 0, `expected look doubt for: ${text}`);
  }

  for (const [text, prove, proof] of [
    ["M is not the midpoint of AB.", "AM = BM", [["AM = BM", "Definition of midpoint"]]],
    ["M is the midpoint of CD.", "AM = BM", [["AM = BM", "Definition of midpoint"]]],
    ["CD is not perpendicular to AB.", "m∠ADC = 90", [["m∠ADC = 90", "Definition of perpendicular"]]],
    ["EF is perpendicular to GH.", "m∠ADC = 90", [["m∠ADC = 90", "Definition of perpendicular"]]],
    ["P is a point on side AX and Q is a point on side AY. AB = AC and AD = AE.", "△ABE ≅ △ACD", [["AB = AC", "Given"], ["AE = AD", "Given"], ["∠A ≅ ∠A", "Reflexive property"], ["△ABE ≅ △ACD", "SAS"]]],
  ]) {
    const res = checkProofPack(proof, prove, { text: { en: text } });
    assert.equal(res.ok, true, text);
    assert.deepEqual(res.notes, [], text);
    assert.ok(res.doubts.length > 0, `expected look doubt for: ${text}`);
  }
});

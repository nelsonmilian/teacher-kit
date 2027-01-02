import assert from "node:assert/strict";
import test from "node:test";
import { loadMathEngineWasm } from "../../src/math_engine.mjs";

const kit = await loadMathEngineWasm();

test("WASM step-chain certificate derivation and deserialization replay", () => {
  const negTask = {
    task_id: "u1-neg-ineq-1",
    statement: "-2x + 6 <= {given.rhs}",
    givens: { rhs: "10" },
    assumptions: ["x is a real number"],
    requested_form: "isolated",
    require_substitution_check: false,
  };
  const fresh = kit.certifyStepChain(negTask);
  assert.equal(fresh.ok, true, fresh.error);
  assert.equal(fresh.replayed, false);
  assert.equal(fresh.family, "step_chains.linear.v1");
  assert.equal(fresh.version, 1);
  assert.equal(fresh.checker, "check_step_chain");
  assert.equal(fresh.formatted, "x ≥ -2");
  assert.equal(fresh.answer_box, "x >= -2");
  assert.equal(fresh.sign_reversals, 1);
  assert.match(fresh.steps.at(-1).displayed_op, /\(<= -> >=\)/);

  const replayed = kit.verifyStepChain(fresh.certificate, negTask);
  assert.equal(replayed.ok, true, replayed.error);
  assert.equal(replayed.replayed, true);
  assert.equal(replayed.formatted, "x ≥ -2");

  // Required substitution check witness.
  const shiftTask = {
    task_id: "shift-scale",
    statement: "3x+2=5",
    givens: {},
    assumptions: ["x is a real number"],
    requested_form: "isolated_value",
    require_substitution_check: true,
  };
  const shift = kit.certifyStepChain(shiftTask);
  assert.equal(shift.ok, true, shift.error);
  assert.equal(shift.answer_box, "1");
  assert.equal(shift.substitution_check.displayed_check, "substitute x = 1 into 3x+2 = 5: 5 = 5");

  // Double sign reversal: swap + divide by negative.
  const dblTask = {
    task_id: "negative-scale",
    statement: "5/6<=-2/3x",
    givens: {},
    assumptions: ["x is a real number"],
    requested_form: "isolated_inequality",
    require_substitution_check: false,
  };
  const dbl = kit.certifyStepChain(dblTask);
  assert.equal(dbl.ok, true, dbl.error);
  assert.equal(dbl.answer_box, "x <= -5/4");
  assert.equal(dbl.sign_reversals, 2);

  // All-solutions and no-solutions cases.
  const all = kit.certifyStepChain({
    task_id: "every",
    statement: "2(x+1)=2x+2",
    requested_form: "all_or_none",
  });
  assert.equal(all.ok, true, all.error);
  assert.equal(all.outcome, "all");
  assert.equal(all.answer_box, "all");
  assert.equal(all.formatted, "(-∞, ∞)");

  const none = kit.certifyStepChain({
    task_id: "none",
    statement: "2(x+1)=2x+3",
    requested_form: "all_or_none",
  });
  assert.equal(none.ok, true, none.error);
  assert.equal(none.outcome, "empty");
  assert.equal(none.answer_box, "none");
  assert.equal(none.formatted, "∅");
});

test("WASM step-chain certificate replay rejects missing task, bad domain/form, whitespace, and tampering", () => {
  const task = {
    task_id: "u1-neg-ineq-2",
    statement: "-2x + 6 <= {given.rhs}",
    givens: { rhs: "10" },
    assumptions: ["x is a real number"],
    requested_form: "isolated",
    require_substitution_check: false,
  };
  const fresh = kit.certifyStepChain(task);
  assert.equal(fresh.ok, true);
  const clone = () => JSON.parse(JSON.stringify(fresh.certificate));

  // Omitting external task on replay must refuse.
  const noTask = kit.verifyStepChain(clone());
  assert.equal(noTask.ok, false);

  // Narrow domain assumption x < 0 must refuse.
  const narrow = kit.certifyStepChain({
    task_id: "wb-narrow",
    statement: "3x + 2 = 5",
    assumptions: ["x < 0"],
    requested_form: "isolated_value",
  });
  assert.equal(narrow.ok, false);
  assert.match(narrow.error, /unsupported domain assumption/);

  // Incompatible requested_form all_or_none on 3x+2=5 must refuse.
  const badForm = kit.certifyStepChain({
    task_id: "wb-bad-form",
    statement: "3x + 2 = 5",
    assumptions: ["x is a real number"],
    requested_form: "all_or_none",
  });
  assert.equal(badForm.ok, false);
  assert.match(badForm.error, /incompatible/);

  // Split-digit whitespace in displayed_after must refuse.
  const splitTask = {
    task_id: "split-check",
    statement: "4t = 12",
    assumptions: ["t is a real number"],
    requested_form: "isolated",
  };
  const splitFresh = kit.certifyStepChain(splitTask);
  assert.equal(splitFresh.ok, true);
  const splitCert = JSON.parse(JSON.stringify(splitFresh.certificate));
  splitCert.witness.steps[0].displayed_after = "t = 1 2";
  const splitRes = kit.verifyStepChain(splitCert, splitTask);
  assert.equal(splitRes.ok, false);
  assert.match(splitRes.error, /canonical rendered/);

  // Substituted task (altered given).
  const subGiven = kit.verifyStepChain(clone(), { ...task, givens: { rhs: "12" } });
  assert.equal(subGiven.ok, false);
  assert.match(subGiven.error, /task binding/);

  // Swapped steps.
  const swapped = clone();
  swapped.witness.steps.reverse();
  assert.equal(kit.verifyStepChain(swapped, task).ok, false);

  // Altered rendered inequality sign.
  const flipped = clone();
  flipped.witness.steps.at(-1).displayed_after = "x <= -2";
  const rFlip = kit.verifyStepChain(flipped, task);
  assert.equal(rFlip.ok, false);
  assert.match(rFlip.error, /canonical rendered/);

  // Altered displayed operation (missing sign flip note).
  const badOp = clone();
  badOp.witness.steps.at(-1).displayed_op = "divide both sides by -2";
  const rOp = kit.verifyStepChain(badOp, task);
  assert.equal(rOp.ok, false);
  assert.match(rOp.error, /displayed operation/);

  // Tampered claimed answer.
  const badAns = clone();
  badAns.witness.claimed_answer = "x >= 2";
  const rAns = kit.verifyStepChain(badAns, task);
  assert.equal(rAns.ok, false);
  assert.match(rAns.error, /claimed answer/);

  // Unknown extra field.
  const extra = clone();
  extra.bypass = true;
  assert.equal(kit.verifyStepChain(extra, task).ok, false);
});

test("WASM step-chain enforces canonical interval notation for requested_form='interval'", () => {
  const cases = [
    ["negative-scale", "5/6<=-2/3x", "(-∞, -5/4]"],
    ["iv-lt", "2x + 1 < 7", "(-∞, 3)"],
    ["iv-gt", "2x + 1 > 7", "(3, ∞)"],
    ["iv-ge", "-2x + 6 <= 10", "[-2, ∞)"],
  ];
  for (const [id, statement, expectedBox] of cases) {
    const t = {
      task_id: id,
      statement,
      givens: {},
      assumptions: ["x is a real number"],
      requested_form: "interval",
      require_substitution_check: false,
    };
    const fresh = kit.certifyStepChain(t);
    assert.equal(fresh.ok, true, `${id}: ${fresh.error}`);
    assert.equal(fresh.answer_box, expectedBox, id);
    const replayed = kit.verifyStepChain(fresh.certificate, t);
    assert.equal(replayed.ok, true, `${id}: ${replayed.error}`);
    assert.equal(replayed.answer_box, expectedBox, id);
  }

  // Equation with requested_form='interval' must refuse.
  const eqIv = kit.certifyStepChain({
    task_id: "iv-eq",
    statement: "3x+2=5",
    assumptions: ["x is a real number"],
    requested_form: "interval",
  });
  assert.equal(eqIv.ok, false);
  assert.match(eqIv.error, /incompatible/);

  // Replaying inequality text or wrong endpoint/direction for interval form must refuse.
  const negTask = {
    task_id: "negative-scale",
    statement: "5/6<=-2/3x",
    givens: {},
    assumptions: ["x is a real number"],
    requested_form: "interval",
    require_substitution_check: false,
  };
  const negFresh = kit.certifyStepChain(negTask);
  assert.equal(negFresh.ok, true);
  for (const badAnswer of ["x <= -5/4", "x ≤ -5/4", "(-∞, -5/4)", "[-5/4, ∞)"]) {
    const tampered = JSON.parse(JSON.stringify(negFresh.certificate));
    tampered.witness.claimed_answer = badAnswer;
    const res = kit.verifyStepChain(tampered, negTask);
    assert.equal(res.ok, false, `expected refusal for ${badAnswer}`);
    assert.match(res.error, /claimed answer/);
  }
});

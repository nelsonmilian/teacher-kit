import test from "node:test";
import assert from "node:assert/strict";
import { loadMathEngineWasm, reportToKitResults } from "../../src/math_engine.mjs";
import Core from "../core.js";

const kit = await loadMathEngineWasm();

test("the shipped p-x trace uses the proved move order on both sides", () => {
  const expr = "(-5/6)-x";
  const other = "7/3";
  const endpoint = "-19/6";
  const reverse = { "=": "=", "<": ">", "<=": ">=", ">": "<", ">=": "<=" };
  for (const op of Object.keys(reverse)) {
    for (const right of [false, true]) {
      const input = right ? [other, op, expr] : [expr, op, other];
      const statement = input.join("");
      const { ok, derivation: d } = kit.solveLinear(statement);
      assert.equal(ok, true, statement);
      assert.deepEqual(d.input, input);
      const facing = right ? reverse[op] : op;
      const expected = reverse[facing];
      const moves = right ? [{ rule: "swap", operand: null, after: [expr, facing, other] }] : [];
      moves.push({ rule: "subtract_from", operand: "-5/6", after: ["x", expected, endpoint] });
      assert.deepEqual(d.steps, moves, statement);
      assert.deepEqual(d.shade, expected === "=" ? null : [
        endpoint, expected.startsWith("<") ? "left" : "right", expected.endsWith("=") ? "closed" : "open",
      ], statement);
      assert.equal(kit.verifyLinear(statement, d).ok, true);
    }
  }
});

const INPUTS = [
  { id: "A", statement: "3(x+2)=24", amount: "2.00", moves: ["divide", "subtract"], story: "ticket" },
  { id: "B", statement: "3x+6=24", amount: "6.00", moves: ["subtract", "divide"], story: "order" },
  { id: "C", statement: "2x+12=24", amount: "12.00", moves: ["subtract", "divide"], story: "order" },
];

function makeFixture({ id, statement }) {
  const problem = {
    id,
    level: "practice",
    form: "direct",
    math: { operation: "isolate", statement, prompt: "tickets" },
  };
  const source = { langs: ["en", "es"], checker: "dsl", problem: [problem] };
  const report = kit.checkPackJson(source);
  assert.equal(report.ok, true, `${id}: ${JSON.stringify(report)}`);
  const r = report.results[0];
  const packedProblem = { ...problem, ...r.lesson };
  const pack = { ...source, problem: [packedProblem] };
  const checked = kit.checkPackJson(pack);
  assert.equal(checked.ok, true, statement);
  const results = reportToKitResults(checked, pack);
  const result = JSON.parse(JSON.stringify(results[0]));
  assert.deepEqual(result.derivation, r.derivation, `${id}: derivation survives round trip`);
  return { id, statement, pack, problem: packedProblem, result, derivation: r.derivation };
}

const fixtures = INPUTS.map(makeFixture);

function grade(fixture, answer, options) {
  return Core.gradeTyped(fixture.problem, answer, { result: fixture.result, ...options });
}

test("equivalent ticket equations preserve their original fee and move order", () => {
  for (const [i, fixture] of fixtures.entries()) {
    const { amount, moves, story } = INPUTS[i];
    const { text, answer } = fixture.problem;
    assert.equal(answer, "x = 6");
    assert.deepEqual(fixture.derivation.steps.map(step => step.rule), moves);
    for (const lang of ["en", "es"]) {
      assert.ok(text[lang].includes("$" + amount), text[lang]);
    }
    assert.ok(text.en.includes(story === "ticket" ? "to each ticket" : "to the whole order"), text.en);
    assert.ok(text.es.includes(story === "ticket" ? "a cada entrada" : "una sola vez al pedido"), text.es);
  }
});

test("only matching statements and full derivations pass verifyLinear", () => {
  for (const statement of fixtures) {
    for (const derivation of fixtures) {
      const verdict = kit.verifyLinear(statement.statement, derivation.derivation);
      assert.equal(
        verdict.ok,
        statement.id === derivation.id,
        `${statement.statement} with ${derivation.id} derivation: ${JSON.stringify(verdict)}`,
      );
    }
  }
});

test("student models accept only compatible assignments", () => {
  const accepted = { A: ["A", "B"], B: ["A", "B"], C: ["C"] };
  let right = 0;
  let model = 0;
  for (const assignment of fixtures) {
    for (const studentModel of fixtures) {
      const got = grade(assignment, "x=6", { model: studentModel.statement, meaning: "price" });
      if (accepted[assignment.id].includes(studentModel.id)) {
        assert.equal(got, "right", `${assignment.id} accepts model ${studentModel.id}`);
        right++;
      } else {
        assert.equal(got, "model", `${assignment.id} rejects model ${studentModel.id}`);
        model++;
      }
    }
  }
  assert.equal(right, 5);
  assert.equal(model, 4);
});

test("the model and meaning must each be correct", () => {
  for (const assignment of fixtures) {
    const badModel = grade(assignment, "x=6", { model: "x=6", meaning: "price" });
    assert.equal(badModel, "model", `${assignment.id} rejects x=6 as its model`);
    const badMeaning = grade(assignment, "x=6", { model: assignment.statement, meaning: "count" });
    assert.equal(badMeaning, "meaning", `${assignment.id} rejects the wrong meaning`);
  }
});

test("the author check rejects exchanged prompts even when the solution is unchanged", () => {
  const [a, b] = fixtures;
  for (const [source, other] of [[a, b], [b, a]]) {
    const copy = structuredClone(source.pack);
    copy.problem[0].text.en = other.problem.text.en;
    assert.equal(kit.checkPackJson(copy).ok, false, source.statement);
  }
});

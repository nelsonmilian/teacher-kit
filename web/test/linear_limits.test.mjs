import test from "node:test";
import assert from "node:assert/strict";
import { loadMathEngineWasm } from "../../src/math_engine.mjs";

const kit = await loadMathEngineWasm();

test("linear solver accepts the 127-bit rational case and refuses the 128-bit case at the numeric limit", () => {
  for (const [bits, numeratorBits, shouldPass] of [
    [127n, 382, true],
    [128n, 385, false],
  ]) {
    const m = (1n << bits) - 1n;
    const y = m - 1n;
    const z = m - 2n;
    const numerator = m * (y * y + z * z);
    const denominator = y * z;
    const expected = `${numerator}/${denominator}`;

    assert.equal(numerator.toString(2).length, numeratorBits);

    const left = `(1/${m})*x-(${z}/${y})=(${y}/${z})`;
    const right = `(${y}/${z})=(1/${m})*x-(${z}/${y})`;

    for (const statement of [left, right]) {
      assert.equal(Buffer.byteLength(statement), 209, statement);

      const result = kit.solveLinear(statement);
      if (shouldPass) {
        assert.equal(result.ok, true, statement);
        assert.equal(result.formatted, `x = ${expected}`, statement);

        const verification = kit.verifyLinear(statement, result.derivation);
        assert.equal(verification.ok, true, statement);
      } else {
        assert.equal(result.ok, false, statement);
        assert.equal(result.status, "limit", statement);
        assert.equal(result.derivation, undefined, statement);
      }
    }
  }
});

test("a graph requires the floor of the endpoint to be in [-10000, 10000]", () => {
  const cases = [
    { input: "10001", endpoint: "10000", pass: true },
    { input: "10001.5", endpoint: "20001/2", pass: true },
    { input: "10002", endpoint: "10001", pass: false },
    { input: "-9999", endpoint: "-10000", pass: true },
    { input: "-9999.5", endpoint: "-20001/2", pass: false },
  ];

  for (const { input, endpoint, pass } of cases) {
    const statement = `x+1>${input}`;
    const shade = [endpoint, "right", "open"];
    const solved = kit.solveLinear(statement);

    assert.equal(solved.ok, true, JSON.stringify(solved));
    assert.equal(solved.formatted, `x > ${endpoint}`, JSON.stringify(solved));
    assert.deepEqual(solved.derivation.shade, shade, statement);

    const lessonResult = kit.linearLesson(statement, { graph: true });
    if (pass) {
      assert.equal(lessonResult.ok, true, statement);
      assert.deepEqual(lessonResult.lesson.key_figure.shade, [shade], statement);
      const [lo, hi] = lessonResult.lesson.figure.line.map(BigInt);
      const [num, den = 1n] = endpoint.split("/").map(BigInt);
      assert.ok(lo * den <= num && num <= hi * den, statement);
    } else {
      assert.equal(lessonResult.ok, false, statement);
      assert.match(lessonResult.error, /graph/i);
      assert.equal(lessonResult.lesson, undefined, statement);
    }
  }
});

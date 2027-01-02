import assert from "node:assert/strict";
import test from "node:test";
import { loadMathEngineWasm } from "../../src/math_engine.mjs";

const kit = await loadMathEngineWasm();

test("WASM Sturm certificate derivation and deserialization replay", () => {
  const fresh = kit.certifySturmRoots("x^3 - 3x + 1");
  assert.equal(fresh.ok, true, fresh.error);
  assert.equal(fresh.replayed, false);
  assert.equal(fresh.family, "algebraic_roots.sturm.v1");
  assert.equal(fresh.version, 1);
  assert.equal(fresh.checker, "check_sturm_roots");
  assert.equal(fresh.roots.length, 3);
  assert.deepEqual(
    fresh.roots.map((r) => [r.kind, r.value.low, r.value.high]),
    [
      ["real_root", "-2", "-1"],
      ["real_root", "0", "1"],
      ["real_root", "1", "2"],
    ],
  );

  const replayed = kit.verifySturmRoots(fresh.certificate, "x^3 - 3x + 1");
  assert.equal(replayed.ok, true, replayed.error);
  assert.equal(replayed.replayed, true);
  assert.deepEqual(replayed.roots, fresh.roots);

  const sq = kit.certifySturmRoots("(x^2 - 2)^2");
  assert.equal(sq.ok, true, sq.error);
  assert.equal(sq.roots.length, 2);
  assert.equal(kit.verifySturmRoots(sq.certificate, "(x^2 - 2)^2").ok, true);

  const sq1 = kit.certifySturmRoots("(x - 1)^2");
  assert.equal(sq1.ok, true, sq1.error);
  assert.equal(sq1.roots.length, 1);
  assert.equal(kit.verifySturmRoots(sq1.certificate, "(x - 1)^2").ok, true);

  const empty = kit.certifySturmRoots("x^4 + 1");
  assert.equal(empty.ok, true, empty.error);
  assert.equal(empty.roots.length, 0);
  assert.equal(kit.verifySturmRoots(empty.certificate, "x^4 + 1").ok, true);

  const altVar = kit.certifySturmRoots("t^3 - 3t + 1");
  assert.equal(altVar.ok, true, altVar.error);
  assert.equal(altVar.roots.length, 3);
  assert.equal(kit.verifySturmRoots(altVar.certificate, "t^3 - 3t + 1").ok, true);
});

test("WASM Sturm certificate replay rejects missing poly and every adversarial tampering", () => {
  const fresh = kit.certifySturmRoots("x^3 - 3x + 1");
  assert.equal(fresh.ok, true);
  const clone = () => JSON.parse(JSON.stringify(fresh.certificate));

  // Omitting external polynomial on replay must refuse.
  const noPoly = kit.verifySturmRoots(clone());
  assert.equal(noPoly.ok, false);

  // Mismatched caller polynomial.
  const wrongCaller = kit.verifySturmRoots(clone(), "x^3 - 3x + 2");
  assert.equal(wrongCaller.ok, false);
  assert.match(wrongCaller.error, /does not match requested polynomial/);

  // Nonroot truncated bound on P = x - 2 (B = 1).
  const lin = kit.certifySturmRoots("x - 2");
  assert.equal(lin.ok, true);
  const badLin = JSON.parse(JSON.stringify(lin.certificate));
  badLin.witness.bound = "1";
  const rLin = kit.verifySturmRoots(badLin, "x - 2");
  assert.equal(rLin.ok, false);
  assert.match(rLin.error, /global bound/);

  // Altered polynomial inside witness (SF1).
  const alteredPoly = clone();
  alteredPoly.witness.poly.coeffs[0] = "2";
  const r1 = kit.verifySturmRoots(alteredPoly, "x^3 - 3x + 1");
  assert.equal(r1.ok, false);
  assert.match(r1.error, /SF1|product identity/);

  // Opposite-signs multi-root interval (-2, 2).
  const multi = clone();
  multi.witness.intervals[0] = { kind: "open", low: "-2", high: "2" };
  const r2 = kit.verifySturmRoots(multi, "x^3 - 3x + 1");
  assert.equal(r2.ok, false);
  assert.match(r2.error, /strictly one root/);

  // Missing interval.
  const missing = clone();
  missing.witness.intervals.pop();
  const r3 = kit.verifySturmRoots(missing, "x^3 - 3x + 1");
  assert.equal(r3.ok, false);
  assert.match(r3.error, /interval count/);

  // Tampered Bezout cofactor (SF3).
  const bezout = clone();
  bezout.witness.bezout_u.coeffs[0] = "99";
  const r4 = kit.verifySturmRoots(bezout, "x^3 - 3x + 1");
  assert.equal(r4.ok, false);
  assert.match(r4.error, /Bezout/);

  // Tampered Sturm chain remainder (ST2).
  const chain = clone();
  chain.witness.sturm_steps[0].quotient.coeffs[0] = "99";
  const r5 = kit.verifySturmRoots(chain, "x^3 - 3x + 1");
  assert.equal(r5.ok, false);
  assert.match(r5.error, /recurrence/);

  // Unknown extra field.
  const extra = clone();
  extra.bypass = true;
  assert.equal(kit.verifySturmRoots(extra, "x^3 - 3x + 1").ok, false);

  // Non-canonical trailing zero.
  const trailing = clone();
  trailing.witness.poly.coeffs.push("0");
  assert.equal(kit.verifySturmRoots(trailing, "x^3 - 3x + 1").ok, false);

  // Degree 17 refused.
  const deg17 = kit.certifySturmRoots("x^17 - 3x + 1");
  assert.equal(deg17.ok, false);
  assert.match(deg17.error, /degree 16/);
});

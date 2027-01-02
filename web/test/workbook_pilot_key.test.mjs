import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { loadMathEngineWasm } from "../../src/math_engine.mjs";
import {
  evaluatePublicationGate,
  generateWorkbookKey,
  renderAnswerKeyMarkdown,
  sha256File,
  verifyWorkbookKey,
} from "../../tools/workbook_key_pilot.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const SLICE_PATH = path.join(ROOT, "samples/workbook-pilot/slice.json");
const REG_PATH = path.join(ROOT, "samples/workbook-pilot/regression-fixtures.json");
const KEY_JSON_PATH = path.join(ROOT, "samples/workbook-pilot/answer-key.json");
const KEY_MD_PATH = path.join(ROOT, "samples/workbook-pilot/answer-key.md");
const CATALOGUE_PATH = path.join(ROOT, "tools/standard_audit/claim_catalogue.json");
const WASM_PATH = path.join(ROOT, "web/wasm/math_engine.wasm");
const STEP_CERT_PATH = path.join(ROOT, "rust/crates/math-engine-core/src/step_cert.rs");
const RUST_PROOF_PATH = path.join(ROOT, "dist/standard-audit/rust-proof.json");

const kit = await loadMathEngineWasm();
const slice = JSON.parse(readFileSync(SLICE_PATH, "utf8"));
const reg = JSON.parse(readFileSync(REG_PATH, "utf8"));
const catalogue = JSON.parse(readFileSync(CATALOGUE_PATH, "utf8"));
const key = JSON.parse(readFileSync(KEY_JSON_PATH, "utf8"));
const keyMd = readFileSync(KEY_MD_PATH, "utf8");
const rustProof = existsSync(RUST_PROOF_PATH)
  ? JSON.parse(readFileSync(RUST_PROOF_PATH, "utf8"))
  : null;
const hashes = {
  slice_sha256: sha256File(SLICE_PATH),
  catalogue_sha256: sha256File(CATALOGUE_PATH),
  wasm_sha256: sha256File(WASM_PATH),
  step_cert_sha256: sha256File(STEP_CERT_PATH),
};

const clone = (v) => JSON.parse(JSON.stringify(v));

test("frozen five workbook answer key verifies cleanly and matches deterministic regeneration", () => {
  assert.deepEqual(
    slice.items.map((i) => i.item_id),
    ["shift-scale", "negative-scale", "rational", "every", "none"],
  );
  const res = verifyWorkbookKey({ kit, slice, key, keyMarkdown: keyMd, catalogue, hashes, rustProof });
  assert.deepEqual(res, { ok: true, verified_items: 5 });
  assert.equal(key.publication_gate.reader_judgment_scope, "nonmathematical_content_only");
  assert.equal(key.publication_gate.publication_ready, false);
  assert.ok(!key.publication_gate.blocks.some((b) => b.startsWith("statement_review:")));
  assert.ok(key.publication_gate.blocks.includes("theorem_replay:pending_owner_approval"));

  const regenerated = generateWorkbookKey({ kit, slice, catalogue, hashes, rustProof });
  assert.deepEqual(regenerated, key);
  assert.equal(renderAnswerKeyMarkdown(regenerated), keyMd);

  // Confirm all extra regression fixtures still certify cleanly.
  for (const r of reg.items) {
    const out = kit.certifyStepChain(r.task);
    assert.equal(out.ok, true, `${r.item_id}: ${out.error}`);
    assert.equal(out.outcome, r.expected_outcome, r.item_id);
  }
});

test("sample workbook verifier rejects every Astra tamper probe", () => {
  // 1. Astra probe: forged answer object (answer: 99).
  const badAnswer = clone(key);
  badAnswer.items[0].answer = 99;
  const rAns = verifyWorkbookKey({ kit, slice, key: badAnswer, catalogue, hashes, rustProof });
  assert.equal(rAns.ok, false);
  assert.ok(rAns.errors.some((e) => e.includes("answer object mismatch")));

  // 2. Astra probe: forged resolved_statement ("x=99") and forged task.statement ("x=99").
  const badStmt = clone(key);
  badStmt.items[0].resolved_statement = "x=99";
  const rStmt = verifyWorkbookKey({ kit, slice, key: badStmt, catalogue, hashes, rustProof });
  assert.equal(rStmt.ok, false);
  assert.ok(rStmt.errors.some((e) => e.includes("resolved_statement mismatch")));

  const badTaskStmt = clone(key);
  badTaskStmt.items[0].task.statement = "x=99";
  const rTaskStmt = verifyWorkbookKey({ kit, slice, key: badTaskStmt, catalogue, hashes, rustProof });
  assert.equal(rTaskStmt.ok, false);
  assert.ok(rTaskStmt.errors.some((e) => e.includes("task object does not match frozen slice")));

  // 3. Astra probe: forged first step after array (["x", "=", "99"]).
  const badAfter = clone(key);
  badAfter.items[0].steps[0].after = ["x", "=", "99"];
  const rAfter = verifyWorkbookKey({ kit, slice, key: badAfter, catalogue, hashes, rustProof });
  assert.equal(rAfter.ok, false);
  assert.ok(rAfter.errors.some((e) => e.includes("field after mismatch")));

  // 4. Astra probe: wrong claim_id (swap claim on subtract step).
  const badClaim = clone(key);
  badClaim.items[0].steps[0].claim_id = "step_chains.linear.v1.swap";
  const rClaim = verifyWorkbookKey({ kit, slice, key: badClaim, catalogue, hashes, rustProof });
  assert.equal(rClaim.ok, false);
  assert.ok(rClaim.errors.some((e) => e.includes("claim_id mismatch")));

  // 5. Modified answer-key.md bytes.
  const rMd = verifyWorkbookKey({
    kit,
    slice,
    key,
    keyMarkdown: `${keyMd}\n<!-- tampered -->\n`,
    catalogue,
    hashes,
    rustProof,
  });
  assert.equal(rMd.ok, false);
  assert.ok(rMd.errors.some((e) => e.includes("answer-key.md bytes")));

  // 6. Dropped planned item.
  const dropped = clone(key);
  dropped.items.pop();
  const rDrop = verifyWorkbookKey({ kit, slice, key: dropped, catalogue, hashes, rustProof });
  assert.equal(rDrop.ok, false);
  assert.ok(rDrop.errors.some((e) => e.includes("planned item count mismatch") || e.includes("missing from answer key")));

  // 7. Swapped steps inside an item's certificate.
  const swapped = clone(key);
  swapped.items[1].certificate.witness.steps.reverse();
  const rSwap = verifyWorkbookKey({ kit, slice, key: swapped, catalogue, hashes, rustProof });
  assert.equal(rSwap.ok, false);
  assert.ok(rSwap.errors.some((e) => e.includes("WASM replay rejected certificate")));

  // 8. Altered rendered sign inside negative-scale certificate.
  const alteredSign = clone(key);
  alteredSign.items[1].certificate.witness.steps.at(-1).displayed_after = "x >= -5/4";
  const rSign = verifyWorkbookKey({ kit, slice, key: alteredSign, catalogue, hashes, rustProof });
  assert.equal(rSign.ok, false);
  assert.ok(rSign.errors.some((e) => e.includes("canonical rendered")));

  // 9. Substituted task/statement in slice.
  const subSlice = clone(slice);
  subSlice.items[0].task.statement = "3x+2=8";
  const rSub = verifyWorkbookKey({ kit, slice: subSlice, key, catalogue, hashes, rustProof });
  assert.equal(rSub.ok, false);
  assert.ok(rSub.errors.some((e) => e.includes("task binding") || e.includes("task object")));

  // 10. Mathematical item labelled reader-judged.
  const readerJudged = clone(key);
  readerJudged.items[0].status = "reader-judged";
  const rRj = verifyWorkbookKey({ kit, slice, key: readerJudged, catalogue, hashes, rustProof });
  assert.equal(rRj.ok, false);
  assert.ok(rRj.errors.some((e) => e.includes("reader-judged is forbidden")));

  // 11. Forged proved status blocked by pending gate.
  const fakeProved = clone(key);
  fakeProved.items[0].status = "proved";
  const rProved = verifyWorkbookKey({ kit, slice, key: fakeProved, catalogue, hashes, rustProof });
  assert.equal(rProved.ok, false);
  assert.ok(rProved.errors.some((e) => e.includes("cannot claim status 'proved'")));

  // 12. Forged family status strings alone cannot authorize publication.
  const forgedFamily = clone(catalogue.families.find((f) => f.id === "step_chains.linear.v1"));
  forgedFamily.review_state.statement_review = "approved";
  forgedFamily.review_state.theorem_replay = "proved";
  const gate = evaluatePublicationGate({
    family: forgedFamily,
    usedClaimIds: new Set([
      "step_chains.linear.v1.subtract",
      "step_chains.linear.v1.chain_completeness",
      "step_chains.linear.v1.substitution_check",
    ]),
    hashes,
    rustProof,
    nativeReplay: null,
    wasmReplayPassed: true,
  });
  assert.equal(gate.publication_ready, false);
  assert.ok(gate.blocks.includes("wrapper_theorem:missing"));
  assert.ok(gate.blocks.some((b) => b.includes("claim_theorem_missing:step_chains.linear.v1.substitution_check")));
  assert.ok(gate.blocks.some((b) => b.includes("comparator_evidence")));
  assert.ok(gate.blocks.some((b) => b.includes("native_replay")));

  // Also confirm a single unapproved individual claim still blocks publication.
  const unapprovedClaimFamily = clone(forgedFamily);
  unapprovedClaimFamily.claims.find(
    (c) => c.id === "step_chains.linear.v1.chain_completeness",
  ).statement_approval = "pending_astra";
  const claimGate = evaluatePublicationGate({
    family: unapprovedClaimFamily,
    usedClaimIds: new Set(["step_chains.linear.v1.chain_completeness"]),
    hashes,
    rustProof,
    nativeReplay: null,
    wasmReplayPassed: true,
  });
  assert.equal(claimGate.publication_ready, false);
  assert.ok(claimGate.blocks.some((b) => b.includes("claim_approval:step_chains.linear.v1.chain_completeness")));
});

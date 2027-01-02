// Minimal M1 sample workbook answer-key generator and independent WASM replay verifier.
// Generates deterministic answer-key.json and answer-key.md from the internal frozen-five
// specification (slice.json carries teacher-only regression expectations, excluded from student
// output; FrozenTask carries no answer key and independent derivation stays mandatory).
// M2-M5 remain held.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { loadMathEngineWasm } from "../src/math_engine.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SLICE_PATH = path.join(ROOT, "samples/workbook-pilot/slice.json");
const KEY_JSON_PATH = path.join(ROOT, "samples/workbook-pilot/answer-key.json");
const KEY_MD_PATH = path.join(ROOT, "samples/workbook-pilot/answer-key.md");
const CATALOGUE_PATH = path.join(ROOT, "tools/standard_audit/claim_catalogue.json");
const WASM_PATH = path.join(ROOT, "web/wasm/math_engine.wasm");
const STEP_CERT_PATH = path.join(ROOT, "rust/crates/math-engine-core/src/step_cert.rs");
const RUST_PROOF_PATH = path.join(ROOT, "dist/standard-audit/rust-proof.json");

const FAMILY_ID = "step_chains.linear.v1";
const COMPLETENESS_CLAIM_ID = `${FAMILY_ID}.chain_completeness`;
const SUBSTITUTION_CLAIM_ID = `${FAMILY_ID}.substitution_check`;

const ROOT_ALLOWED_KEYS = new Set([
  "schema_version",
  "slice_id",
  "product_kind",
  "benchmark_framework",
  "planned_count",
  "hashes",
  "publication_gate",
  "items",
]);

const HASH_ALLOWED_KEYS = new Set([
  "slice_sha256",
  "catalogue_sha256",
  "wasm_sha256",
  "step_cert_sha256",
]);

const GATE_ALLOWED_KEYS = new Set([
  "reader_judgment_scope",
  "publication_ready",
  "blocks",
]);

const ITEM_ALLOWED_KEYS = new Set([
  "item_id",
  "benchmark",
  "layout",
  "source_fixture",
  "prompt",
  "work",
  "status",
  "review_state",
  "task",
  "resolved_statement",
  "variable",
  "steps",
  "completeness_claim_id",
  "substitution_claim_id",
  "substitution_check",
  "sign_reversals",
  "answer",
  "formatted",
  "answer_box",
  "outcome",
  "shade",
  "certificate",
]);

const STEP_ALLOWED_KEYS = new Set([
  "step_id",
  "prev_step_id",
  "rule",
  "operand",
  "displayed_op",
  "after",
  "displayed_after",
  "claim_id",
]);

const SUB_ALLOWED_KEYS = new Set([
  "variable",
  "value",
  "lhs_value",
  "rhs_value",
  "displayed_check",
]);

export function sha256File(filePath) {
  return createHash("sha256").update(readFileSync(filePath)).digest("hex");
}

function getFamily(catalogue) {
  const family = (catalogue?.families || []).find((f) => f.id === FAMILY_ID);
  if (!family) {
    throw new Error(`Claim catalogue missing family ${FAMILY_ID}`);
  }
  return family;
}

function claimMap(family) {
  const map = new Map();
  for (const c of family.claims || []) map.set(c.id, c);
  return map;
}

function exactKeys(obj, allowed, label, errors) {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) {
    errors.push(`${label}: expected object`);
    return;
  }
  for (const k of Object.keys(obj)) {
    if (!allowed.has(k)) errors.push(`${label}: unexpected field '${k}'`);
  }
  for (const k of allowed) {
    if (!(k in obj)) errors.push(`${label}: missing field '${k}'`);
  }
}

function isApprovedClaim(claim) {
  return (
    claim &&
    (claim.statement_approval === "approved" || claim.statement_approval === "approved_astra")
  );
}

/**
 * Evaluate the 5-part publication gate:
 *  1. Family statement_review is approved AND theorem_replay === "proved".
 *  2. Every used individual claim is approved AND has a non-null theorem declaration.
 *  3. Fresh comparator evidence (`rust-proof.json`) matches live wasm_sha256 and step_cert.rs
 *     sha256, and includes the family wrapper declaration plus every used claim theorem.
 *  4. Native Rust replay evidence is present and matches live wasm_sha256 and step_cert.rs sha256.
 *  5. WASM replay passed for every planned item with fresh hashes.
 *
 * Two family status strings alone can NEVER authorize publication.
 */
export function evaluatePublicationGate({
  family,
  usedClaimIds,
  hashes,
  rustProof = null,
  nativeReplay = null,
  wasmReplayPassed = false,
}) {
  const blocks = [];
  const rs = family.review_state || {};

  // (1) Family review state
  if (rs.statement_review !== "approved" && rs.statement_review !== "approved_astra") {
    blocks.push(`statement_review:${rs.statement_review || "missing"}`);
  }
  if (rs.theorem_replay !== "proved") {
    blocks.push(`theorem_replay:${rs.theorem_replay || "missing"}`);
  }

  // (2) Every used individual claim must be approved and bound to a theorem.
  const claims = claimMap(family);
  const requiredTheorems = new Set();
  if (family.lean_declaration) {
    requiredTheorems.add(family.lean_declaration);
  } else {
    blocks.push("wrapper_theorem:missing");
  }
  for (const claimId of [...usedClaimIds].sort()) {
    const claim = claims.get(claimId);
    if (!claim) {
      blocks.push(`claim_missing:${claimId}`);
      continue;
    }
    if (!isApprovedClaim(claim)) {
      blocks.push(`claim_approval:${claimId}:${claim.statement_approval || "missing"}`);
    }
    if (!claim.theorem) {
      blocks.push(`claim_theorem_missing:${claimId}`);
    } else {
      requiredTheorems.add(claim.theorem);
    }
  }

  // (3) Fresh comparator evidence tied to shipped wasm and step_cert.rs.
  if (!rustProof || typeof rustProof !== "object") {
    blocks.push("comparator_evidence:missing");
  } else {
    if (rustProof.wasm_sha256 !== hashes.wasm_sha256) {
      blocks.push("comparator_evidence:stale_wasm_sha256");
    }
    const runtime = rustProof.runtime || {};
    const stepCertKey = "rust/crates/math-engine-core/src/step_cert.rs";
    if (!hashes.step_cert_sha256 || runtime[stepCertKey] !== hashes.step_cert_sha256) {
      blocks.push("comparator_evidence:stale_step_cert_sha256");
    }
    const rawTheorems = rustProof.claims?.theorems;
    const theorems = new Set(
      Array.isArray(rawTheorems) ? rawTheorems : Object.keys(rawTheorems || {}),
    );
    for (const thm of [...requiredTheorems].sort()) {
      if (!theorems.has(thm)) {
        blocks.push(`comparator_theorem_missing:${thm}`);
      }
    }
  }

  // (4) Fresh native Rust replay evidence tied to shipped build hashes.
  if (
    !nativeReplay ||
    nativeReplay.ok !== true ||
    nativeReplay.wasm_sha256 !== hashes.wasm_sha256 ||
    nativeReplay.step_cert_sha256 !== hashes.step_cert_sha256
  ) {
    blocks.push("native_replay:missing_or_stale");
  }

  // (5) WASM replay across all planned items.
  if (!wasmReplayPassed) {
    blocks.push("wasm_replay:failed");
  }

  return {
    reader_judgment_scope: "nonmathematical_content_only",
    publication_ready: blocks.length === 0,
    blocks,
  };
}

function collectUsedClaimIds(items) {
  const used = new Set();
  for (const item of items) {
    used.add(item.completeness_claim_id);
    if (item.substitution_claim_id) used.add(item.substitution_claim_id);
    for (const s of item.steps || []) used.add(s.claim_id);
  }
  return used;
}

export function generateWorkbookKey({
  kit,
  slice,
  catalogue,
  hashes,
  rustProof = null,
  nativeReplay = null,
}) {
  const family = getFamily(catalogue);
  const claims = claimMap(family);
  if (!claims.has(COMPLETENESS_CLAIM_ID)) {
    throw new Error(`Claim catalogue missing ${COMPLETENESS_CLAIM_ID}`);
  }
  if (!claims.has(SUBSTITUTION_CLAIM_ID)) {
    throw new Error(`Claim catalogue missing ${SUBSTITUTION_CLAIM_ID}`);
  }
  if (slice.planned_count !== slice.items.length) {
    throw new Error(`Slice planned_count (${slice.planned_count}) != items.length (${slice.items.length})`);
  }
  if (slice.reader_judgment_scope !== "nonmathematical_content_only") {
    throw new Error("reader_judgment_scope must be nonmathematical_content_only");
  }

  const rawItems = slice.items.map((item) => {
    const fresh = kit.certifyStepChain(item.task);
    if (!fresh.ok) {
      throw new Error(`${item.item_id}: certifyStepChain failed: ${fresh.error}`);
    }
    const certClone = JSON.parse(JSON.stringify(fresh.certificate));
    const replayed = kit.verifyStepChain(certClone, item.task);
    if (!replayed.ok || !replayed.replayed) {
      throw new Error(`${item.item_id}: immediate WASM replay failed: ${replayed.error || "not replayed"}`);
    }
    if (replayed.outcome !== item.expected_outcome) {
      throw new Error(
        `${item.item_id}: expected outcome ${item.expected_outcome}, got ${replayed.outcome}`,
      );
    }
    if (item.expected_answer_box !== undefined && replayed.answer_box !== item.expected_answer_box) {
      throw new Error(
        `${item.item_id}: expected answer_box ${item.expected_answer_box}, got ${replayed.answer_box}`,
      );
    }
    if (item.expected_reversals !== undefined && replayed.sign_reversals !== item.expected_reversals) {
      throw new Error(
        `${item.item_id}: expected sign_reversals ${item.expected_reversals}, got ${replayed.sign_reversals}`,
      );
    }
    if (item.task.require_substitution_check && !replayed.substitution_check) {
      throw new Error(`${item.item_id}: missing required substitution_check witness`);
    }

    const steps = replayed.steps.map((step) => {
      const claimId = `${FAMILY_ID}.${step.rule}`;
      if (!claims.has(claimId)) {
        throw new Error(`${item.item_id}: unknown claim_id ${claimId}`);
      }
      return {
        step_id: step.step_id,
        prev_step_id: step.prev_step_id,
        rule: step.rule,
        operand: step.operand,
        displayed_op: step.displayed_op,
        after: step.after,
        displayed_after: step.displayed_after,
        claim_id: claimId,
      };
    });

    return {
      item_id: item.item_id,
      benchmark: item.benchmark,
      layout: item.layout,
      source_fixture: item.source_fixture,
      prompt: item.prompt,
      work: item.work,
      status: "certificate-checked",
      review_state: { ...family.review_state },
      task: item.task,
      resolved_statement: replayed.resolved_statement,
      variable: replayed.variable,
      steps,
      completeness_claim_id: COMPLETENESS_CLAIM_ID,
      substitution_claim_id: replayed.substitution_check ? SUBSTITUTION_CLAIM_ID : null,
      substitution_check: replayed.substitution_check ?? null,
      sign_reversals: replayed.sign_reversals,
      answer: replayed.answer,
      formatted: replayed.formatted,
      answer_box: replayed.answer_box,
      outcome: replayed.outcome,
      shade: replayed.shade,
      certificate: certClone,
    };
  });

  const gate = evaluatePublicationGate({
    family,
    usedClaimIds: collectUsedClaimIds(rawItems),
    hashes,
    rustProof,
    nativeReplay,
    wasmReplayPassed: true,
  });
  const items = rawItems.map((it) => ({
    ...it,
    status: gate.publication_ready ? "proved" : "certificate-checked",
  }));

  return {
    schema_version: 1,
    slice_id: slice.slice_id,
    product_kind: slice.product_kind,
    benchmark_framework: slice.benchmark_framework,
    planned_count: slice.planned_count,
    hashes: {
      slice_sha256: hashes.slice_sha256,
      catalogue_sha256: hashes.catalogue_sha256,
      wasm_sha256: hashes.wasm_sha256,
      step_cert_sha256: hashes.step_cert_sha256,
    },
    publication_gate: gate,
    items,
  };
}

export function verifyWorkbookKey({
  kit,
  slice,
  key,
  keyMarkdown = undefined,
  catalogue,
  hashes,
  rustProof = null,
  nativeReplay = null,
}) {
  const errors = [];
  let family;
  try {
    family = getFamily(catalogue);
  } catch (err) {
    return { ok: false, errors: [err.message] };
  }
  const claims = claimMap(family);

  exactKeys(key, ROOT_ALLOWED_KEYS, "root", errors);
  if (key.schema_version !== 1) errors.push(`unsupported schema_version: ${key.schema_version}`);
  if (key.slice_id !== slice.slice_id) errors.push(`slice_id mismatch: ${key.slice_id} != ${slice.slice_id}`);
  if (key.product_kind !== slice.product_kind) errors.push(`product_kind mismatch`);
  if (key.benchmark_framework !== slice.benchmark_framework) errors.push(`benchmark_framework mismatch`);

  exactKeys(key.hashes, HASH_ALLOWED_KEYS, "hashes", errors);
  for (const field of HASH_ALLOWED_KEYS) {
    if (!key.hashes || key.hashes[field] !== hashes[field]) {
      errors.push(`stale or missing hash ${field}`);
    }
  }

  exactKeys(key.publication_gate, GATE_ALLOWED_KEYS, "publication_gate", errors);
  const gate = key.publication_gate || {};
  if (gate.reader_judgment_scope !== "nonmathematical_content_only") {
    errors.push(`invalid reader_judgment_scope: ${gate.reader_judgment_scope}`);
  }

  const sliceItems = slice.items || [];
  const keyItems = Array.isArray(key.items) ? key.items : [];
  if (
    key.planned_count !== slice.planned_count ||
    slice.planned_count !== sliceItems.length ||
    keyItems.length !== sliceItems.length
  ) {
    errors.push(
      `planned item count mismatch (key.planned_count=${key.planned_count}, slice.planned_count=${slice.planned_count}, slice.items=${sliceItems.length}, key.items=${keyItems.length})`,
    );
  }

  const sliceById = new Map();
  for (const s of sliceItems) sliceById.set(s.item_id, s);
  const seenIds = new Set();
  let wasmReplayAllOk = keyItems.length === sliceItems.length;

  for (let idx = 0; idx < keyItems.length; idx++) {
    const item = keyItems[idx];
    const id = item?.item_id || `<index-${idx}>`;
    exactKeys(item, ITEM_ALLOWED_KEYS, id, errors);
    if (seenIds.has(id)) {
      errors.push(`${id}: duplicate item_id in answer key`);
      wasmReplayAllOk = false;
      continue;
    }
    seenIds.add(id);

    const sliceItem = sliceById.get(id);
    if (!sliceItem) {
      errors.push(`${id}: item not present in frozen slice`);
      wasmReplayAllOk = false;
      continue;
    }
    if (sliceItems[idx] && sliceItems[idx].item_id !== id) {
      errors.push(`${id}: item order mismatch (expected ${sliceItems[idx].item_id} at index ${idx})`);
    }
    if (item.status === "reader-judged") {
      errors.push(`${id}: reader-judged is forbidden for mathematical assertions`);
      wasmReplayAllOk = false;
      continue;
    }
    if (!isDeepStrictEqual(item.review_state, family.review_state)) {
      errors.push(`${id}: review_state does not match catalogue`);
    }
    for (const field of ["benchmark", "layout", "source_fixture", "prompt", "work"]) {
      if (!isDeepStrictEqual(item[field], sliceItem[field])) {
        errors.push(`${id}: field ${field} does not match frozen slice`);
      }
    }
    if (!isDeepStrictEqual(item.task, sliceItem.task)) {
      errors.push(`${id}: task object does not match frozen slice`);
    }
    if (item.completeness_claim_id !== COMPLETENESS_CLAIM_ID) {
      errors.push(`${id}: completeness_claim_id must be ${COMPLETENESS_CLAIM_ID}, got ${item.completeness_claim_id}`);
    }
    if (!claims.has(item.completeness_claim_id)) {
      errors.push(`${id}: unknown completeness_claim_id ${item.completeness_claim_id}`);
    }

    let certClone;
    try {
      certClone = JSON.parse(JSON.stringify(item.certificate));
    } catch {
      errors.push(`${id}: certificate is not serializable JSON`);
      wasmReplayAllOk = false;
      continue;
    }

    const replayed = kit.verifyStepChain(certClone, sliceItem.task);
    if (!replayed.ok || !replayed.replayed) {
      errors.push(`${id}: WASM replay rejected certificate: ${replayed.error || "not replayed"}`);
      wasmReplayAllOk = false;
      continue;
    }
    if (!isDeepStrictEqual(item.certificate, replayed.certificate)) {
      errors.push(`${id}: stored certificate differs from canonical replayed certificate`);
    }
    if (replayed.resolved_statement !== item.resolved_statement) {
      errors.push(`${id}: resolved_statement mismatch`);
    }
    if (replayed.variable !== item.variable) {
      errors.push(`${id}: variable mismatch (${item.variable} != ${replayed.variable})`);
    }
    if (!isDeepStrictEqual(item.answer, replayed.answer)) {
      errors.push(`${id}: answer object mismatch`);
    }
    if (replayed.formatted !== item.formatted) {
      errors.push(`${id}: formatted answer mismatch (${item.formatted} != ${replayed.formatted})`);
    }
    if (replayed.answer_box !== item.answer_box) {
      errors.push(`${id}: answer_box mismatch (${item.answer_box} != ${replayed.answer_box})`);
    }
    if (sliceItem.expected_answer_box !== undefined && item.answer_box !== sliceItem.expected_answer_box) {
      errors.push(`${id}: answer_box does not match slice expected_answer_box (${sliceItem.expected_answer_box})`);
    }
    if (replayed.outcome !== item.outcome || item.outcome !== sliceItem.expected_outcome) {
      errors.push(`${id}: outcome mismatch (${item.outcome} / ${replayed.outcome} / ${sliceItem.expected_outcome})`);
    }
    if (!isDeepStrictEqual(item.shade, replayed.shade)) {
      errors.push(`${id}: shade mismatch`);
    }
    if (item.sign_reversals !== replayed.sign_reversals) {
      errors.push(`${id}: sign_reversals mismatch (${item.sign_reversals} != ${replayed.sign_reversals})`);
    }
    if (sliceItem.expected_reversals !== undefined && item.sign_reversals !== sliceItem.expected_reversals) {
      errors.push(`${id}: sign_reversals does not match slice expected_reversals (${sliceItem.expected_reversals})`);
    }

    const expectedSub = replayed.substitution_check ?? null;
    if (sliceItem.task.require_substitution_check && !expectedSub) {
      errors.push(`${id}: missing required substitution_check witness`);
    }
    if (expectedSub !== null) {
      exactKeys(item.substitution_check, SUB_ALLOWED_KEYS, `${id}.substitution_check`, errors);
      if (item.substitution_claim_id !== SUBSTITUTION_CLAIM_ID) {
        errors.push(`${id}: substitution_claim_id must be ${SUBSTITUTION_CLAIM_ID}`);
      }
      if (!claims.has(SUBSTITUTION_CLAIM_ID)) {
        errors.push(`${id}: unknown substitution_claim_id ${SUBSTITUTION_CLAIM_ID}`);
      }
    } else if (item.substitution_claim_id !== null) {
      errors.push(`${id}: unexpected substitution_claim_id without substitution_check witness`);
    }
    if (!isDeepStrictEqual(item.substitution_check, expectedSub)) {
      errors.push(`${id}: substitution_check mismatch`);
    }

    if (!Array.isArray(item.steps) || item.steps.length !== replayed.steps.length) {
      errors.push(`${id}: step count mismatch`);
      wasmReplayAllOk = false;
      continue;
    }
    for (let i = 0; i < replayed.steps.length; i++) {
      const want = replayed.steps[i];
      const got = item.steps[i];
      exactKeys(got, STEP_ALLOWED_KEYS, `${id}.steps[${i}]`, errors);
      const expectedClaimId = `${FAMILY_ID}.${want.rule}`;
      if (got.claim_id !== expectedClaimId) {
        errors.push(`${id} step ${i + 1}: claim_id mismatch (${got.claim_id} != ${expectedClaimId})`);
      }
      if (!claims.has(got.claim_id)) {
        errors.push(`${id} step ${i + 1}: unknown claim_id ${got.claim_id}`);
      }
      for (const field of ["step_id", "prev_step_id", "rule", "operand", "displayed_op", "after", "displayed_after"]) {
        if (!isDeepStrictEqual(got[field], want[field])) {
          errors.push(`${id} step ${i + 1}: field ${field} mismatch`);
        }
      }
    }
  }

  for (const s of sliceItems) {
    if (!seenIds.has(s.item_id)) {
      errors.push(`${s.item_id}: planned item missing from answer key`);
      wasmReplayAllOk = false;
    }
  }

  const expectedGate = evaluatePublicationGate({
    family,
    usedClaimIds: collectUsedClaimIds(keyItems.filter((it) => it && typeof it === "object")),
    hashes,
    rustProof,
    nativeReplay,
    wasmReplayPassed: wasmReplayAllOk && errors.length === 0,
  });
  if (!expectedGate.publication_ready && gate.publication_ready !== false) {
    errors.push(
      `publication_ready cannot be true while gate blocks remain (${expectedGate.blocks.join(", ")})`,
    );
  }
  if (!isDeepStrictEqual(gate.blocks, expectedGate.blocks)) {
    errors.push(`publication_gate.blocks mismatch`);
  }
  for (const item of keyItems) {
    if (item?.status === "proved" && !expectedGate.publication_ready) {
      errors.push(
        `${item.item_id}: item cannot claim status 'proved' while gate blocks remain (${expectedGate.blocks.join(", ")})`,
      );
    }
    if (item?.status !== "proved" && item?.status !== "certificate-checked") {
      errors.push(`${item?.item_id}: invalid status '${item?.status}'`);
    }
  }

  if (keyMarkdown !== undefined) {
    const expectedMd = renderAnswerKeyMarkdown(key);
    if (keyMarkdown !== expectedMd) {
      errors.push("answer-key.md bytes do not match deterministic renderAnswerKeyMarkdown output");
    }
  }

  return errors.length === 0 ? { ok: true, verified_items: seenIds.size } : { ok: false, errors };
}

export function renderAnswerKeyMarkdown(key) {
  const lines = [
    `# Certified Sample Workbook Answer Key (\`${key.slice_id}\`)`,
    "",
    `- **Product kind:** \`${key.product_kind}\``,
    `- **Framework:** \`${key.benchmark_framework}\``,
    `- **Planned items:** ${key.planned_count} (all present, replayed in WASM)`,
    `- **Reader judgment scope:** \`${key.publication_gate.reader_judgment_scope}\` (nonmathematical content only)`,
    `- **Publication ready:** \`${key.publication_gate.publication_ready}\``,
    `- **Pending blocks:** ${key.publication_gate.blocks.length ? key.publication_gate.blocks.map((b) => `\`${b}\``).join(", ") : "none"}`,
    `- **Hashes:** slice \`${key.hashes.slice_sha256.slice(0, 12)}\`, catalogue \`${key.hashes.catalogue_sha256.slice(0, 12)}\`, wasm \`${key.hashes.wasm_sha256.slice(0, 12)}\`, step_cert \`${key.hashes.step_cert_sha256.slice(0, 12)}\``,
    "",
    "> **Status note:** Every item below is `certificate-checked` via independent WASM deserialization replay. No Lean theorem proof is claimed for the `step_cert` wrapper while statement review, individual claim approvals, comparator evidence, and owner-approved Lean replay remain pending.",
    "",
  ];

  for (const item of key.items) {
    lines.push(`## ${item.item_id} — \`${item.benchmark}\` (\`${item.layout}\`)`);
    lines.push("");
    lines.push(`- **Source fixture:** \`${item.source_fixture}\``);
    lines.push(`- **Prompt:** ${item.prompt}`);
    lines.push(`- **Work instruction:** ${item.work}`);
    lines.push(`- **Status:** \`${item.status}\``);
    lines.push(`- **Frozen statement:** \`${item.task.statement}\``);
    if (Object.keys(item.task.givens || {}).length > 0) {
      const givensText = Object.entries(item.task.givens)
        .map(([k, v]) => `${k}=${v}`)
        .join(", ");
      lines.push(`- **Givens:** \`${givensText}\``);
    }
    lines.push(`- **Resolved statement:** \`${item.resolved_statement}\``);
    lines.push(`- **Assumptions:** ${item.task.assumptions.join("; ")}`);
    lines.push(`- **Answer box:** \`${item.answer_box}\` (derived: \`${item.formatted}\`, outcome: \`${item.outcome}\`, sign reversals: ${item.sign_reversals}, completeness claim: \`${item.completeness_claim_id}\`)`);
    if (item.substitution_check) {
      lines.push(`- **Substitution check:** \`${item.substitution_check.displayed_check}\` (claim: \`${item.substitution_claim_id}\`)`);
    }
    lines.push(`- **Certificate:** \`${item.certificate.family}\` v${item.certificate.version} (\`${item.certificate.checker}\`)`);
    lines.push("");
    lines.push("| Step | Prev | Rule | Displayed operation | Result | Claim ID |");
    lines.push("| --- | --- | --- | --- | --- | --- |");
    for (const s of item.steps) {
      const prev = s.prev_step_id === null ? "—" : `\`${s.prev_step_id}\``;
      lines.push(`| \`${s.step_id}\` | ${prev} | \`${s.rule}\` | ${s.displayed_op} | \`${s.displayed_after}\` | \`${s.claim_id}\` |`);
    }
    lines.push("");
  }

  return `${lines.join("\n").trimEnd()}\n`;
}

function loadInputs() {
  const slice = JSON.parse(readFileSync(SLICE_PATH, "utf8"));
  const catalogue = JSON.parse(readFileSync(CATALOGUE_PATH, "utf8"));
  const rustProof = existsSync(RUST_PROOF_PATH)
    ? JSON.parse(readFileSync(RUST_PROOF_PATH, "utf8"))
    : null;
  const hashes = {
    slice_sha256: sha256File(SLICE_PATH),
    catalogue_sha256: sha256File(CATALOGUE_PATH),
    wasm_sha256: sha256File(WASM_PATH),
    step_cert_sha256: sha256File(STEP_CERT_PATH),
  };
  return { slice, catalogue, rustProof, hashes };
}

async function runCli() {
  const mode = process.argv[2] || "--write";
  if (mode !== "--write" && mode !== "--verify") {
    console.error("usage: node tools/workbook_key_pilot.mjs [--write|--verify]");
    process.exit(2);
  }
  const kit = await loadMathEngineWasm();
  const { slice, catalogue, rustProof, hashes } = loadInputs();

  if (mode === "--write") {
    const key = generateWorkbookKey({ kit, slice, catalogue, hashes, rustProof });
    const jsonText = `${JSON.stringify(key, null, 2)}\n`;
    const mdText = renderAnswerKeyMarkdown(key);
    writeFileSync(KEY_JSON_PATH, jsonText, "utf8");
    writeFileSync(KEY_MD_PATH, mdText, "utf8");
    const check = verifyWorkbookKey({
      kit,
      slice,
      key: JSON.parse(jsonText),
      keyMarkdown: mdText,
      catalogue,
      hashes,
      rustProof,
    });
    if (!check.ok) {
      console.error("Generated key failed verification:", check.errors.join("; "));
      process.exit(1);
    }
    console.log(`Wrote and verified ${check.verified_items} items to samples/workbook-pilot/answer-key.{json,md}`);
    return;
  }

  const key = JSON.parse(readFileSync(KEY_JSON_PATH, "utf8"));
  const keyMarkdown = readFileSync(KEY_MD_PATH, "utf8");
  const check = verifyWorkbookKey({ kit, slice, key, keyMarkdown, catalogue, hashes, rustProof });
  if (!check.ok) {
    console.error("Answer key verification failed:");
    for (const err of check.errors) console.error(`  - ${err}`);
    process.exit(1);
  }
  console.log(`Verified ${check.verified_items} of ${slice.planned_count} certified pilot items (publication_ready=${key.publication_gate.publication_ready}).`);
}

function isMainEntry() {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1]);
  } catch {
    return fileURLToPath(import.meta.url) === process.argv[1];
  }
}

if (isMainEntry()) {
  runCli();
}

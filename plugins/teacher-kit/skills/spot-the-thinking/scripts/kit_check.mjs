// Zero-install JavaScript loader and CLI for Teacher Kit's Rust/WASM checker (web/wasm/kit_check.wasm).
// Requires only Node 20+ (or any modern browser) — no Rust, no Cargo, no Python, no npm packages.
//
// CLI usage:
//   node src/kit_check.mjs validate samples/*/pack.toml
//   node src/kit_check.mjs pack path/to/pack.toml
//   node src/kit_check.mjs plan path/to/plan.toml
//   node src/kit_check.mjs pack-json          (reads pack JSON on stdin, prints KitChecks results JSON)
//   node src/kit_check.mjs eval '2 * (5 * 4 + 5 * 3 + 4 * 3)'
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const WEB = existsSync(join(HERE, "web")) ? join(HERE, "web") : join(HERE, "..", "web");
const DEFAULT_WASM = join(WEB, "wasm", "kit_check.wasm");
const ENCODER = new TextEncoder();
const DECODER = new TextDecoder();

/**
 * Convert a Rust PackCheckReport into the result array shape expected by check_answers.mjs & KitPages.fromChecks.
 */
export function reportToKitResults(report) {
  const schemaNotes = report.schema_errors || [];
  if (schemaNotes.length && !(report.results || []).length) {
    return [{ id: "pack", ok: false, notes: schemaNotes, doubts: [] }];
  }
  return (report.results || []).map((r, idx) => {
    const kept = {};
    for (const [name, entry] of Object.entries(r.kept || {})) {
      kept[name] = {
        text: entry.formatted,
        tex: entry.tex ?? entry.formatted,
        math: Boolean(entry.math),
        number: Boolean(entry.number),
        expression: Boolean(entry.expression),
      };
    }
    const notes = (idx === 0 ? schemaNotes : []).concat(r.errors || []);
    const out = {
      id: r.id,
      ok: Boolean(r.ok && notes.length === 0),
      notes,
      doubts: r.doubts || [],
      kept,
    };
    if (Array.isArray(r.traps) && r.traps.length) {
      out.traps = r.traps;
    }
    // What the drawing engine needs to set the key's picture beside, and what the page groups and counts by.
    for (const field of ["worked", "of", "open", "proof", "words"]) {
      if (r[field] !== undefined) out[field] = r[field];
    }
    return out;
  });
}

/**
 * Instantiate the compiled Rust/WASM checker from a Uint8Array / Buffer (or default path in Node).
 */
export async function loadKitWasm(wasmBytes) {
  const bytes = wasmBytes || readFileSync(DEFAULT_WASM);
  const { instance } = await WebAssembly.instantiate(bytes, {});
  const {
    memory,
    alloc,
    dealloc,
    kit_version,
    validate_pack_toml,
    check_pack_toml,
    check_pack_json,
    check_plan_toml,
    eval_dsl,
    verify_proof,
  } = instance.exports;

  function readPacked(packed) {
    const ptr = Number(packed >> 32n);
    const len = Number(packed & 0xffffffffn);
    try {
      const view = new Uint8Array(memory.buffer, ptr, len);
      return DECODER.decode(view);
    } finally {
      dealloc(ptr, len);
    }
  }

  function callText(fn, text) {
    const encoded = ENCODER.encode(text);
    const inPtr = alloc(encoded.length);
    new Uint8Array(memory.buffer, inPtr, encoded.length).set(encoded);
    let packed;
    try {
      packed = fn(inPtr, encoded.length);
    } finally {
      dealloc(inPtr, encoded.length);
    }
    return readPacked(packed);
  }

  return {
    version: () => readPacked(kit_version()),
    validatePackToml: (toml) => JSON.parse(callText(validate_pack_toml, toml)),
    checkPackToml: (toml) => JSON.parse(callText(check_pack_toml, toml)),
    checkPackJson: (pack) =>
      JSON.parse(callText(check_pack_json, typeof pack === "string" ? pack : JSON.stringify(pack))),
    checkPlanToml: (toml) => JSON.parse(callText(check_plan_toml, toml)),
    evalDsl: (expr, opts = {}) => JSON.parse(callText(eval_dsl, JSON.stringify({ expr, ...opts }))),
    verifyProof: (steps, varName = "x") =>
      JSON.parse(callText(verify_proof, JSON.stringify({ steps, var: varName }))),
  };
}

async function runCli() {
  const [cmd, ...rest] = process.argv.slice(2);
  if (!cmd) {
    console.error("usage: node src/kit_check.mjs <validate|pack|plan|pack-json|eval> <args...>");
    process.exit(2);
  }
  const kit = await loadKitWasm();
  if (cmd === "pack-json") {
    const raw = readFileSync(0, "utf8");
    const report = kit.checkPackJson(raw);
    const results = reportToKitResults(report);
    process.stdout.write(JSON.stringify(results));
    process.exit(report.ok ? 0 : 1);
  } else if (!rest.length) {
    console.error("usage: node src/kit_check.mjs <validate|pack|plan|pack-json|eval> <args...>");
    process.exit(2);
  } else if (cmd === "validate") {
    let failed = 0;
    for (const file of rest) {
      const res = kit.validatePackToml(readFileSync(file, "utf8"));
      if (res.ok) {
        console.log(`ok  ${file}`);
      } else {
        failed += 1;
        console.error(`ERR ${file}: ${res.errors.join("; ")}`);
      }
    }
    process.exit(failed ? 1 : 0);
  } else if (cmd === "pack") {
    const report = kit.checkPackToml(readFileSync(rest[0], "utf8"));
    console.log(JSON.stringify(report, null, 2));
    process.exit(report.ok ? 0 : 1);
  } else if (cmd === "plan") {
    const report = kit.checkPlanToml(readFileSync(rest[0], "utf8"));
    console.log(JSON.stringify(report, null, 2));
    process.exit(report.ok ? 0 : 1);
  } else if (cmd === "eval") {
    const opts = rest[1] ? JSON.parse(rest[1]) : {};
    const res = kit.evalDsl(rest[0], opts);
    console.log(JSON.stringify(res, null, 2));
    process.exit(res.ok ? 0 : 1);
  } else {
    console.error(`unknown command: ${cmd}`);
    process.exit(2);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  runCli();
}

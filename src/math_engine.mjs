// Zero-install JavaScript loader and CLI for the math engine: Teacher Kit's Rust checker, built to web/wasm/math_engine.wasm.
// Requires only Node 20+ — no Rust, no Cargo, no Python, no npm packages.
//
// CLI usage:
//   node src/math_engine.mjs validate tests/fixtures/format_v1/*.pack.toml   (TOML in format version 1)
//   node src/math_engine.mjs pack path/to/pack.toml                          (format version 1)
//   node src/math_engine.mjs plan path/to/plan.toml                          (format version 1)
//   python3 src/pack_file.py --json pack.toml | node src/math_engine.mjs pack-json
//                                               (any format version: reads pack JSON on stdin, prints KitChecks JSON)
//   node src/math_engine.mjs eval '2 * (5 * 4 + 5 * 3 + 4 * 3)'
//   node src/math_engine.mjs teach '3x+2=5'
//   node src/math_engine.mjs teach 'x^3=-125'
//   node src/math_engine.mjs teach '14>15-x' '{"lang":"es","graph":true,"prompt":"words"}'
//   node src/math_engine.mjs linear '3x+2=5' | node src/math_engine.mjs verify-linear '3x+2=5'
//   node src/math_engine.mjs roots 'x^2=12' | node src/math_engine.mjs verify-roots 'x^2=12'
//   node src/math_engine.mjs try 'given.top / 4' '{"given":{"top":3}}'
//                                         (one check, said in a line or two: its kind, its value, what it kept)
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { instantiateMathEngine, lessonText } from "./math_engine_wasm.mjs";
import { createRequire } from "node:module";
import { isDeepStrictEqual } from "node:util";

const HERE = dirname(fileURLToPath(import.meta.url));
const WEB = existsSync(join(HERE, "web")) ? join(HERE, "web") : join(HERE, "..", "web");
const DEFAULT_WASM = join(WEB, "wasm", "math_engine.wasm");

// Share the conversion with the page so answer forms survive both paths.
export const reportToKitResults = createRequire(import.meta.url)(join(WEB, "core.js")).dslReportToResults;

/**
 * Instantiate the compiled Rust/WASM checker from a Uint8Array / Buffer (or default path in Node).
 */
export async function loadMathEngineWasm(wasmBytes) {
  const bytes = wasmBytes || readFileSync(DEFAULT_WASM);
  return instantiateMathEngine(bytes);
}

/**
 * What one check gives, in a line or two for whoever is writing it: the kind of value, the value in plain marks and,
 * where it differs, in LaTeX, then what the check kept. A check the engine refuses is said with its reason.
 */
export function tried(res) {
  if (!res.ok) return `refused: ${res.error}`;
  const kept = Object.entries(res.kept || {}).map(([name, one]) => `${name} = ${one.formatted}`);
  const typeset = res.latex && res.latex !== res.formatted ? `   (LaTeX: ${res.latex})` : "";
  return `${res.value.kind}: ${res.formatted}${typeset}${kept.length ? `\nkeeps ${kept.join(", ")}` : ""}`;
}

// A saved power certificate contains exact terms. The assignment comes from
// the caller. Recompute the entire result, including the signed target. A
// certificate is compared on its math: one an older kit wrote also names a
// standard, which is no part of it, so it is read without that code.
function roots(kit, statement, source) {
  const result = kit.powerLesson(statement);
  if (!result.ok) return result;
  const {ok, formatted, derivation} = result;
  const checked = {ok, formatted, derivation};
  if (source === undefined) return checked;
  let input;
  try {
    input = JSON.parse(source);
  } catch {
    return {ok: false, error: "Expected a JSON root certificate on stdin"};
  }
  const math = facts => {
    if (!facts || typeof facts !== "object" || Array.isArray(facts)) return facts;
    const {benchmark, ...rest} = facts;
    return rest;
  };
  input = math(input);
  if (input && typeof input === "object" && Object.hasOwn(input, "derivation")) input = {...input, derivation: math(input.derivation)};
  if (isDeepStrictEqual(input, derivation) || isDeepStrictEqual(input, checked)) return checked;
  return {ok: false, error: "The root certificate differs from the checked assignment or solution set"};
}

function verifyInput(kit, statement, source) {
  let input;
  try {
    input = JSON.parse(source);
  } catch {
    return {ok: false, error: "Expected a JSON derivation on stdin"};
  }
  if (!input || !Object.hasOwn(input, "derivation")) return kit.verifyLinear(statement, input);
  const checked = kit.verifyLinear(statement, input.derivation);
  if (!checked.ok) return checked;
  if (input.ok !== true || input.formatted !== checked.formatted || Object.keys(input).length !== 3) {
    return {ok: false, error: "The solver response differs from the checked result"};
  }
  return checked;
}

function teach(kit, statement, rawOptions) {
  let options;
  try {
    options = JSON.parse(rawOptions ?? "{}");
  } catch {
    return {ok: false, error: "Expected lesson options as JSON"};
  }
  const result = /[²³^]/.test(statement) ? kit.powerLesson(statement, options) : kit.linearLesson(statement, options);
  if (!result.ok) return result;
  const {prompt, steps} = lessonText(result.lesson, options.lang);
  return {ok: true, text: [prompt, ...steps].join("\n")};
}

const usage = "usage: node src/math_engine.mjs <validate|pack|plan|pack-json|lesson-pack|linear-pack|eval|try|linear|verify-linear|roots|verify-roots|teach> <args...>";

async function runCli() {
  const [cmd, ...rest] = process.argv.slice(2);
  if (!cmd) {
    console.error(usage);
    process.exit(2);
  }
  const kit = await loadMathEngineWasm();
  if (cmd === "lesson-pack" || cmd === "linear-pack") {
    // The authoring loader needs the checked fields, before validating the
    // rest of a worksheet. No user-supplied program is evaluated here.
    const report = kit.checkPackJson(readFileSync(0, "utf8"));
    const output = report.ok ? report.results.map(r => r.lesson) :
      report.schema_errors.concat(report.results.flatMap(r => [...r.errors, ...r.doubts]));
    process.stdout.write(JSON.stringify(output));
    process.exitCode = report.ok ? 0 : 1;
  } else if (cmd === "pack-json") {
    const raw = readFileSync(0, "utf8");
    const report = kit.checkPackJson(raw);
    const results = reportToKitResults(report, JSON.parse(raw));
    process.stdout.write(JSON.stringify(results));
    process.exitCode = report.ok ? 0 : 1;
  } else if (!rest.length) {
    console.error(usage);
    process.exit(2);
  } else if (cmd === "teach") {
    const result = teach(kit, rest[0], rest[1]);
    if (result.ok) console.log(result.text);
    else console.error(result.error);
    process.exitCode = result.ok ? 0 : 1;
  } else if (cmd === "roots" || cmd === "verify-roots") {
    const result = roots(kit, rest[0], cmd === "verify-roots" ? readFileSync(0, "utf8") : undefined);
    console.log(JSON.stringify(result, null, 2));
    process.exitCode = result.ok ? 0 : 1;
  } else if (cmd === "linear" || cmd === "verify-linear") {
    const result = cmd === "linear" ? kit.solveLinear(rest[0]) : verifyInput(kit, rest[0], readFileSync(0, "utf8"));
    console.log(JSON.stringify(result, null, 2));
    process.exitCode = result.ok ? 0 : 1;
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
    process.exitCode = report.ok ? 0 : 1;
  } else if (cmd === "plan") {
    const report = kit.checkPlanToml(readFileSync(rest[0], "utf8"));
    console.log(JSON.stringify(report, null, 2));
    process.exitCode = report.ok ? 0 : 1;
  } else if (cmd === "eval") {
    const opts = rest[1] ? JSON.parse(rest[1]) : {};
    const res = kit.evalDsl(rest[0], opts);
    console.log(JSON.stringify(res, null, 2));
    process.exit(res.ok ? 0 : 1);
  } else if (cmd === "try") {
    const res = kit.evalDsl(rest[0], rest[1] ? JSON.parse(rest[1]) : {});
    console.log(tried(res));
    process.exit(res.ok ? 0 : 1);
  } else {
    console.error(`unknown command: ${cmd}`);
    process.exit(2);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  runCli();
}

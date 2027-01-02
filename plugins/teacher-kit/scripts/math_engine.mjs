// Zero-install JavaScript loader and CLI for the math engine: Teacher Kit's Rust checker, built to web/wasm/math_engine.wasm.
// Requires only Node 20+ — no Rust, no Cargo, no Python, no npm packages.
//
// CLI usage:
//   python3 src/pack_file.py --json pack.toml | node src/math_engine.mjs pack-json
//                                               (reads pack JSON on stdin, prints KitChecks JSON: the engine reads JSON alone)
//   node src/math_engine.mjs eval '2 * (5 * 4 + 5 * 3 + 4 * 3)'
//   node src/math_engine.mjs math '2(x + 1) = 8'
//   node src/math_engine.mjs chain '2(x + 1) = 8' '2x = 6' 'x = 3'
//   node src/math_engine.mjs try 'derivative(4x⁴ − 6x³)'
//   node src/math_engine.mjs teach '3x+2=5'
//   node src/math_engine.mjs teach 'x^3=-125'
//   node src/math_engine.mjs teach '14>15-x' '{"lang":"es","graph":true,"prompt":"words"}'
//   node src/math_engine.mjs linear '3x+2=5' | node src/math_engine.mjs verify-linear '3x+2=5'
//   node src/math_engine.mjs roots 'x^2=12' | node src/math_engine.mjs verify-roots 'x^2=12'
//   node src/math_engine.mjs try 'given.top / 4' '{"given":{"top":3}}'
//                                         (one check, said in a line or two: its kind, its value, what it kept)
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { findUnsafeNumber, instantiateMathEngine, lessonText, parseJsonPreserveUnsafeInts, reportToKitResults } from "./math_engine_wasm.mjs";
import { isDeepStrictEqual } from "node:util";

const HERE = dirname(fileURLToPath(import.meta.url));
const WEB = existsSync(join(HERE, "web")) ? join(HERE, "web") : join(HERE, "..", "web");
const DEFAULT_WASM = join(WEB, "wasm", "math_engine.wasm");

export { findUnsafeNumber, parseJsonPreserveUnsafeInts, reportToKitResults };

/**
 * Instantiate the compiled Rust/WASM checker from a Uint8Array / Buffer (or default path in Node).
 */
export async function loadMathEngineWasm(wasmBytes) {
  const bytes = wasmBytes || readFileSync(DEFAULT_WASM);
  return instantiateMathEngine(bytes);
}

function bigGcd(a, b) {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y !== 0n) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x || 1n;
}

function parseRatStr(s) {
  const str = String(s).trim();
  const [n, d = "1"] = str.split("/");
  return [BigInt(n), BigInt(d)];
}

function formatRatPair(num, den) {
  if (den < 0n) {
    num = -num;
    den = -den;
  }
  const g = bigGcd(num, den);
  num /= g;
  den /= g;
  return den === 1n ? String(num) : `${num}/${den}`;
}

function formatMonomial(key) {
  if (!key) return "";
  const counts = [];
  for (const ch of key) {
    if (counts.length && counts[counts.length - 1][0] === ch) counts[counts.length - 1][1] += 1;
    else counts.push([ch, 1]);
  }
  return counts.map(([ch, n]) => (n === 1 ? ch : `${ch}^${n}`)).join("");
}

function formatSparsePoly(map) {
  const entries = Object.entries(map || {});
  if (!entries.length) return "0";
  entries.sort(([ka], [kb]) => {
    const da = ka.length;
    const db = kb.length;
    if (da !== db) return db - da;
    return ka.localeCompare(kb);
  });
  let out = "";
  for (let i = 0; i < entries.length; i++) {
    const [key, raw] = entries[i];
    const [num, den] = parseRatStr(raw);
    if (num === 0n) continue;
    const neg = num < 0n;
    const absStr = formatRatPair(neg ? -num : num, den);
    const mono = formatMonomial(key);
    const term = !mono ? absStr : absStr === "1" ? mono : `${absStr}${mono}`;
    if (!out) out = neg ? `-${term}` : term;
    else out += neg ? ` - ${term}` : ` + ${term}`;
  }
  return out || "0";
}

function isConstantPoly(map) {
  return Object.keys(map || {}).every((k) => k === "");
}

function samePolyUpToScale(a, b) {
  const ka = Object.keys(a || {}).sort();
  const kb = Object.keys(b || {}).sort();
  if (ka.length !== kb.length || !ka.length) return false;
  for (let i = 0; i < ka.length; i++) if (ka[i] !== kb[i]) return false;
  const [n0, d0] = parseRatStr(a[ka[0]]);
  const [m0, e0] = parseRatStr(b[kb[0]]);
  // ratio = (a/b) = (n0*e0) / (d0*m0)
  const rn = n0 * e0;
  const rd = d0 * m0;
  for (const k of ka) {
    const [ni, di] = parseRatStr(a[k]);
    const [mi, ei] = parseRatStr(b[k]);
    // ni/di == (rn/rd) * (mi/ei)  <=>  ni*rd*ei == di*rn*mi
    if (ni * rd * ei !== di * rn * mi) return false;
  }
  return true;
}

function exactToRatStr(ex) {
  if (typeof ex === "string") return ex;
  if (!ex || typeof ex !== "object") return null;
  const { num, den } = ex;
  if (!Array.isArray(num) || !Array.isArray(den) || den.length !== 1) return null;
  const [denTerm, denCoeff] = den[0];
  if (!denTerm || denTerm.imag || (denTerm.powers && denTerm.powers.length)) return null;
  if (denCoeff !== "1") return null;
  if (num.length === 0) return "0";
  if (num.length !== 1) return null;
  const [numTerm, numCoeff] = num[0];
  if (!numTerm || numTerm.imag || (numTerm.powers && numTerm.powers.length)) return null;
  return String(numCoeff);
}

function formatExactTermBody(term) {
  if (!term || typeof term !== "object") return "";
  const parts = [];
  for (const [base, exp] of term.powers || []) {
    if (base === "pi") {
      parts.push(exp === "1" ? "π" : `π^(${exp})`);
    } else if (base && typeof base === "object" && "prime" in base) {
      parts.push(exp === "1/2" ? `√${base.prime}` : `${base.prime}^(${exp})`);
    } else if (base && typeof base === "object" && "root" in base) {
      parts.push(`root(${base.root})^(${exp})`);
    } else {
      parts.push(`${String(base)}^(${exp})`);
    }
  }
  if (term.imag) parts.push("i");
  return parts.join("");
}

function formatExactSum(terms) {
  if (!Array.isArray(terms) || !terms.length) return "0";
  let out = "";
  for (const [term, raw] of terms) {
    const [num, den] = parseRatStr(raw);
    if (num === 0n) continue;
    const neg = num < 0n;
    const absStr = formatRatPair(neg ? -num : num, den);
    const body = formatExactTermBody(term);
    const piece = !body ? absStr : absStr === "1" ? body : `${absStr}${body}`;
    if (!out) out = neg ? `-${piece}` : piece;
    else out += neg ? ` - ${piece}` : ` + ${piece}`;
  }
  return out || "0";
}

function formatExactCoeff(ex) {
  const rat = exactToRatStr(ex);
  if (rat !== null) return rat;
  if (!ex || typeof ex !== "object") return String(ex ?? "");
  const numStr = formatExactSum(ex.num);
  const denRat = exactToRatStr({ num: ex.den, den: [[{ imag: false, powers: [] }, "1"]] });
  if (denRat === "1") return numStr;
  const denStr = denRat !== null ? denRat : `(${formatExactSum(ex.den)})`;
  return ex.num.length > 1 ? `(${numStr})/${denStr}` : `${numStr}/${denStr}`;
}

function negateExact(ex) {
  if (!ex || typeof ex !== "object" || !Array.isArray(ex.num)) return null;
  return {
    num: ex.num.map(([term, raw]) => {
      const [num, den] = parseRatStr(raw);
      return [term, formatRatPair(-num, den)];
    }),
    den: ex.den,
  };
}

function formatAlgebraicExclusion(map) {
  if (!map || typeof map !== "object") return `${map} ≠ 0`;
  const plain = {};
  let allRat = true;
  for (const [k, v] of Object.entries(map)) {
    const r = exactToRatStr(v);
    if (r === null) {
      allRat = false;
      break;
    }
    plain[k] = r;
  }
  if (allRat) return formatExclusion(plain);
  const keys = Object.keys(map);
  const varKeys = keys.filter((k) => k !== "");
  if (varKeys.length === 1 && [...varKeys[0]].length === 1 && exactToRatStr(map[varKeys[0]]) === "1") {
    const v = varKeys[0];
    const cNeg = keys.includes("") ? negateExact(map[""]) : null;
    if (cNeg) return `${v} ≠ ${formatExactCoeff(cNeg)}`;
  }
  const entries = Object.entries(map).sort(([ka], [kb]) => {
    if (ka.length !== kb.length) return kb.length - ka.length;
    return ka.localeCompare(kb);
  });
  let out = "";
  for (const [key, val] of entries) {
    const coeff = formatExactCoeff(val);
    if (coeff === "0") continue;
    const mono = formatMonomial(key);
    const term = !mono ? coeff : coeff === "1" ? mono : coeff === "-1" ? `-${mono}` : `(${coeff})${mono}`;
    if (!out) out = term;
    else if (term.startsWith("-")) out += ` - ${term.slice(1)}`;
    else out += ` + ${term}`;
  }
  return `${out || "0"} ≠ 0`;
}

function formatExclusion(map) {
  const keys = Object.keys(map || {});
  const varKeys = keys.filter((k) => k !== "");
  if (varKeys.length === 1 && [...varKeys[0]].length === 1) {
    const v = varKeys[0];
    const [cn, cd] = parseRatStr(map[v]);
    const [dn, dd] = keys.includes("") ? parseRatStr(map[""]) : [0n, 1n];
    // c*v + d != 0  =>  v != -d/c
    const root = formatRatPair(-dn * cd, dd * cn);
    return `${v} ≠ ${root}`;
  }
  return `${formatSparsePoly(map)} ≠ 0`;
}

function formatGuardExpr(val) {
  if (!val || typeof val !== "object") return String(val ?? "");
  switch (val.kind) {
    case "rational":
      return String(val.value);
    case "poly": {
      const { var: v, coeffs } = val.value;
      const map = {};
      coeffs.forEach((c, i) => {
        if (String(c) !== "0") map[v.repeat(i)] = String(c);
      });
      return formatSparsePoly(map);
    }
    case "multi":
      return formatSparsePoly(val.value);
    case "fraction": {
      const top = formatSparsePoly(val.value.top);
      return isConstantPoly(val.value.bottom) ? top : `(${top})/(${formatSparsePoly(val.value.bottom)})`;
    }
    case "real_root": {
      const { poly, low, high } = val.value;
      return `root(${formatGuardExpr({ kind: "poly", value: poly })}, (${low}, ${high}))`;
    }
    case "function": {
      const { op, args = [] } = val.value;
      if (op === "identity" && args.length === 1) return formatGuardExpr(args[0]);
      if (op === "neg" && args.length === 1) return `-${formatGuardExpr(args[0])}`;
      if (args.length === 1) return `${op}(${formatGuardExpr(args[0])})`;
      if (args.length === 2 && ["+", "-", "*", "/", "^"].includes(op)) {
        return `(${formatGuardExpr(args[0])} ${op} ${formatGuardExpr(args[1])})`;
      }
      return `${op}(${args.map(formatGuardExpr).join(", ")})`;
    }
    default:
      return String(val.value ?? "");
  }
}

function singleVarName(val) {
  if (!val || typeof val !== "object") return null;
  if (val.kind === "text" && typeof val.value === "string" && [...val.value].length === 1) return val.value;
  if (val.kind === "poly" && val.value?.coeffs?.length === 2 && val.value.coeffs[0] === "0" && val.value.coeffs[1] === "1") {
    return val.value.var;
  }
  return null;
}

function valueConditions(val) {
  const out = [];
  const seen = new Set();
  const push = (s) => {
    if (s && !seen.has(s)) {
      seen.add(s);
      out.push(s);
    }
  };
  function walk(node) {
    if (!node || typeof node !== "object") return;
    if (node.kind === "fraction" && node.value) {
      const { bottom, excluded = [] } = node.value;
      for (const ex of excluded) {
        if (isConstantPoly(bottom) || !samePolyUpToScale(ex, bottom)) {
          push(formatExclusion(ex));
        }
      }
    } else if (node.kind === "algebraic" && node.value) {
      const { bottom, excluded = [] } = node.value;
      if (excluded.length && (!bottom || Object.keys(bottom).every((k) => k === ""))) {
        for (const ex of excluded) {
          push(typeof ex === "object" ? formatAlgebraicExclusion(ex) : `${ex} ≠ 0`);
        }
      }
    } else if (node.kind === "structured" && node.value?.form === "equation") {
      const { left, right } = node.value;
      const lhsVar = singleVarName(left);
      if (
        lhsVar &&
        right?.kind === "fraction" &&
        isConstantPoly(right.value?.bottom) &&
        Array.isArray(right.value?.excluded) &&
        right.value.excluded.length > 0
      ) {
        const deg = Array.isArray(right.value?.degenerate) ? right.value.degenerate : [];
        for (const ex of right.value.excluded) {
          const cond = formatExclusion(ex);
          if (deg.some((d) => samePolyUpToScale(d, ex))) {
            const zeroCond = cond.replace(" ≠ ", " = ");
            push(`${cond}; when ${zeroCond}, every real ${lhsVar} satisfies the equation`);
          } else {
            push(cond);
          }
        }
        return;
      }
      walk(left);
      walk(right);
    } else if (node.kind === "structured" && node.value?.form === "periodic" && node.value.series) {
      const s = node.value.series;
      if (Array.isArray(s.starts) && s.starts.length > 0 && s.letter) {
        push(`${s.letter} ∈ ℤ`);
      }
      for (const ex of s.excluded || []) push(ex);
    } else if (node.kind === "function" && node.value) {
      for (const g of node.value.positive || []) {
        push(`${formatGuardExpr(g)} > 0`);
      }
      for (const a of node.value.args || []) {
        walk(a);
      }
    } else if ((node.kind === "list" || node.kind === "tuple" || node.kind === "set") && Array.isArray(node.value)) {
      for (const item of node.value) walk(item);
    }
  }
  walk(val);
  return out;
}

function isCollection(val) {
  return Boolean(val && typeof val === "object" && (val.kind === "list" || val.kind === "tuple" || val.kind === "set") && Array.isArray(val.value));
}

function hasNestedCollection(val) {
  if (!val || (val.kind !== "list" && val.kind !== "tuple") || !Array.isArray(val.value)) return false;
  return val.value.some((item) => isCollection(item));
}

function formatNestedValue(val) {
  if (!val || typeof val !== "object") return String(val ?? "");
  if (val.kind === "list" || val.kind === "tuple") {
    return `[${val.value.map(formatNestedValue).join(", ")}]`;
  }
  if (val.kind === "set") {
    return `{${val.value.map(formatNestedValue).join(", ")}}`;
  }
  if (val.kind === "rational") return String(val.value);
  if (val.kind === "point" && val.value) return `(${val.value.x}, ${val.value.y})`;
  if (val.kind === "bool" || val.kind === "text") return String(val.value);
  return formatGuardExpr(val);
}

/**
 * Detect `//` outside string literals and `#` line comments in interactive `try` input.
 * Authored checks keep `//` as a comment; `try` refuses it to prevent confusion with integer division.
 */
export function findDoubleSlashInTry(expr) {
  const src = String(expr ?? "");
  let quote = null;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quote) {
      if (ch === "\\") {
        i += 1;
      } else if (ch === quote) {
        quote = null;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === "#") {
      while (i < src.length && src[i] !== "\n") i += 1;
      continue;
    }
    if (ch === "/" && src[i + 1] === "/") {
      const lineStart = src.lastIndexOf("\n", i - 1) + 1;
      const lineEndIdx = src.indexOf("\n", i + 2);
      const lineEnd = lineEndIdx === -1 ? src.length : lineEndIdx;
      const before = src.slice(lineStart, i).trim();
      const after = src.slice(i + 2, lineEnd).trim();
      const lhsMatch = before.match(/([A-Za-z0-9_.]+)$/);
      const rhsMatch = after.match(/^(-?[A-Za-z0-9_.]+)/);
      const lhs = lhsMatch?.[1];
      const rhs = rhsMatch?.[1];
      if (lhs && rhs) {
        return `syntax error: // starts a comment in checks, not integer division; use floor(${lhs}/${rhs}) for integer division, or # for a comment`;
      }
      return "syntax error: // starts a comment in checks, not integer division; use floor(a/b) for integer division, or # for a comment";
    }
  }
  return null;
}

export function tryExpr(kit, expr, opts = {}) {
  const slashErr = findDoubleSlashInTry(expr);
  if (slashErr) return { ok: false, error: slashErr };
  if (!opts || Object.keys(opts).length === 0) {
    return kit.tryMath(expr);
  }
  return kit.evalDsl(expr, opts);
}

/**
 * What one check gives, in a line or two for whoever is writing it: the kind of value, the value in plain marks and,
 * where it differs, in LaTeX, then what the check kept. A check the engine refuses is said with its reason.
 */
export function tried(res) {
  if (!res.ok) return `refused: ${res.error}`;
  const kept = Object.entries(res.kept || {}).map(([name, one]) => `${name} = ${one.formatted}`);
  const shown = hasNestedCollection(res.value) ? formatNestedValue(res.value) : res.formatted;
  const typeset = !hasNestedCollection(res.value) && res.latex && res.latex !== res.formatted ? `   (LaTeX: ${res.latex})` : "";
  const conds = Array.isArray(res.conditions) && res.conditions.length ? res.conditions : valueConditions(res.value);
  const where = conds.length ? `   (where ${conds.join("; ")})` : "";
  const angleNote = res.angles ? `   (angles: ${res.angles})` : "";
  const echoed = res.interpreted ? `\ninterpreted: ${res.interpreted}` : "";
  return `${res.value.kind}: ${shown}${typeset}${where}${angleNote}${kept.length ? `\nkeeps ${kept.join(", ")}` : ""}${echoed}`;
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
    input = parseJsonPreserveUnsafeInts(source);
  } catch {
    return {ok: false, error: "Expected a JSON root certificate on stdin"};
  }
  // A certificate is the math alone: one that holds anything else, a standard's code among them, differs.
  if (isDeepStrictEqual(input, derivation) || isDeepStrictEqual(input, checked)) return checked;
  return {ok: false, error: "The root certificate differs from the checked assignment or solution set"};
}

function verifyInput(kit, statement, source) {
  let input;
  try {
    input = parseJsonPreserveUnsafeInts(source);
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
    options = parseJsonPreserveUnsafeInts(rawOptions ?? "{}");
  } catch {
    return {ok: false, error: "Expected lesson options as JSON"};
  }
  const result = /[²³^]/.test(statement) ? kit.powerLesson(statement, options) : kit.linearLesson(statement, options);
  if (!result.ok) return result;
  const {prompt, steps} = lessonText(result.lesson, options.lang);
  return {ok: true, text: [prompt, ...steps].join("\n")};
}

const usage = "usage: node src/math_engine.mjs <pack-json|lesson-pack|linear-pack|eval|math|chain|try|linear|verify-linear|roots|verify-roots|teach> <args...>\n" +
  "A pack reaches the engine as JSON: python3 src/pack_file.py --json pack.toml | node src/math_engine.mjs pack-json";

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
    const results = reportToKitResults(report);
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
  } else if (cmd === "chain") {
    const report = kit.checkChain(rest[0], rest.slice(1));
    console.log(JSON.stringify(report, null, 2));
    process.exitCode = report.ok ? 0 : 1;
  } else if (cmd === "eval" || cmd === "math" || cmd === "try") {
    if (rest.length > (cmd === "math" ? 1 : 2)) {
      console.error(usage);
      process.exit(2);
    }
    let res;
    if (cmd === "math") {
      res = kit.evalMath(rest[0]);
    } else if (cmd === "try" && rest.length === 1) {
      const slashErr = findDoubleSlashInTry(rest[0]);
      res = slashErr ? { ok: false, error: slashErr } : kit.tryMath(rest[0]);
    } else {
      // Supplying bindings always asks for the strict authored language.
      res = tryExpr(kit, rest[0], rest[1] ? parseJsonPreserveUnsafeInts(rest[1]) : {});
    }
    console.log(cmd === "try" ? tried(res) : JSON.stringify(res, null, 2));
    process.exitCode = res.ok ? 0 : 1;
  } else {
    console.error(`unknown command: ${cmd}\n${usage}`);
    process.exit(2);
  }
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

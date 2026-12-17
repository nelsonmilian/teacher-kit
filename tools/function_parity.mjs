// Run the example programs in functions.test.mjs through both pack checkers.
// A shared key means both readers accept it. Independent mathematical oracles
// and checks on deliberately wrong answers live in oracle_classroom.py.
import {createHash} from "node:crypto";
import {mkdirSync, readFileSync, writeFileSync} from "node:fs";
import {createRequire} from "node:module";
import {join} from "node:path";
import {loadMathEngineWasm, reportToKitResults} from "../src/math_engine.mjs";

import {witnesses} from "./function_domains.mjs";

const require = createRequire(import.meta.url);
const K = require("../web/core.js");
const Sval = require("../web/sval.min.js");
const parser = new Sval({sourceType:"module"});
const wasm = await loadMathEngineWasm();
const source = readFileSync(new URL("../web/test/functions.test.mjs", import.meta.url), "utf8");
const suite = parser.parse(source);
const preamble = suite.body.flatMap(s => s.declarations || []).find(d => d.id.name === "PRE").init.value;
const letters = new Set(parser.parse(preamble).body[0].declarations.map(d => d.id.name));

// Read syntax only. Never execute arbitrary test source in the Node context.
function* programs(node, parent, grandparent) {
  if (node.type === "Literal" && typeof node.value === "string" &&
      /^(?:return |(?:let|const|var) )/.test(node.value) && /(?:^|;)\s*return /.test(node.value)) {
    if (parent.callee?.name === "refused") return;
    const inputs = grandparent?.properties?.find(p => p.key?.name === "given")?.value;
    const given = inputs && Object.fromEntries(inputs.properties.map(p => {
      if (p.value.type !== "Literal") throw new Error("Expected literal givens");
      return [p.key.name, p.value.value];
    }));
    yield {js:node.value, line:source.slice(0, node.start).split("\n").length, given};
  }
  for (const item of Object.values(node)) {
    for (const child of Array.isArray(item) ? item : [item]) {
      if (child?.type) yield* programs(child, node, parent);
    }
  }
}

// Translate the small shared arithmetic language explicitly. In particular,
// preserve strings, local names and property access when translating records.
function translate(js) {
  const local = new Set(), needed = new Set();
  const body = parser.parse("function check(){" + js + "}").body[0].body.body;
  function expression(n) {
    switch (n.type) {
      case "Identifier":
        if (n.name === "Infinity") return '"inf"';
        if (letters.has(n.name) && !local.has(n.name)) needed.add(n.name);
        return n.name;
      case "Literal": return JSON.stringify(n.value);
      case "ArrayExpression": return "[" + n.elements.map(expression).join(",") + "]";
      case "ObjectExpression": return "record(" + n.properties.flatMap(p => [
        JSON.stringify(p.key.name ?? p.key.value), expression(p.value)
      ]).join(",") + ")";
      case "CallExpression": return expression(n.callee) + "(" + n.arguments.map(expression).join(",") + ")";
      case "MemberExpression":
        return expression(n.object) + (n.computed ? "[" + expression(n.property) + "]" : "." + n.property.name);
      case "UnaryExpression":
        if (n.operator !== "-") break;
        if (n.argument.name === "Infinity") return '"-inf"';
        return "(-" + expression(n.argument) + ")";
      case "BinaryExpression":
        if (!["+", "-", "*", "/"].includes(n.operator)) break;
        return "(" + expression(n.left) + n.operator + expression(n.right) + ")";
    }
    throw new Error("Unsupported checker syntax " + n.type + " in " + js);
  }
  const lines = [];
  for (const stmt of body) {
    if (stmt.type === "VariableDeclaration") {
      for (const decl of stmt.declarations) {
        lines.push("let " + decl.id.name + "=" + expression(decl.init));
        local.add(decl.id.name);
      }
    } else if (stmt.type === "ReturnStatement" && stmt === body.at(-1)) {
      lines.push(expression(stmt.argument));
    } else throw new Error("Unsupported statement in " + js);
  }
  return [...Array.from(needed, c => 'let ' + c + '=P("' + c + '")'), ...lines].join("; ");
}

function readKey(c, checker, answer) {
  const js = checker === "js";
  const item = {id:"p", form:"direct", text:{en:"Compute " + c.js}, answer,
    show_as:"math", check:js ? preamble + c.js : c.code, given:c.given};
  const pack = {checker, langs:["en"], problem:[item]};
  const [r] = js ? K.checkPack(pack) : reportToKitResults(wasm.checkPackJson(pack));
  if (!r || r.id !== item.id) throw new Error("No individual result at line " + c.line);
  return r;
}

function domainCheck(c, witness, bindings) {
  const {simplified, input, left, right} = witness;
  const rightCode = bindings + simplified;
  // A bare constant or variable isn't a computation for an authored pack.
  // For these cases compare the canonical printout directly.
  const out = wasm.evalDsl(rightCode);
  if (!out.ok || (out.formatted !== c.jsPlain && out.latex !== c.jsPlain &&
      !readKey({...c, code:rightCode}, "dsl", c.jsPlain).ok)) {
    return {disposition:"witness failure", reason:"The alternate program must encode the JS key."};
  }
  const evaluate = (code, expected) => {
    const expr = code === bindings + "1" ? code :
      code + (simplified.startsWith("Equation(") ? ".right" : "") + ".at(" + input + ")";
    const result = wasm.evalDsl(expr);
    if (expected === null) {
      if (!result.ok && /division by zero|is undefined|negative number|real root|to the power 0|ln needs a positive/.test(result.error)) return;
    } else if (result.ok && (result.formatted === expected || result.latex === expected ||
      readKey({...c,code:expr}, "dsl",expected).ok)) return;
    throw new Error("Expected " + expected + " in " + expr + ", received " + (result.formatted || result.error));
  };
  evaluate(c.code, left);
  const base = bindings + "(" + simplified + ")";
  evaluate(simplified === "1" ? rightCode : base, right);
  if (left === right) throw new Error("Witness needs different outcomes");
  return {disposition:"different domains", witness:input, reason:"Original gives " + (left ?? "undefined") +
    ", simplified key gives " + (right ?? "undefined") + "."};
}

function audit(c) {
  c.code = translate(c.js);
  const js = K.runCheck(preamble + c.js, null, c.given);
  if (js.error) return {disposition:"JS error", reason:js.error};
  c.jsPlain = String(K.show(js.value));
  c.jsMath = K.tex(js.value);
  const result = wasm.evalDsl(c.code, {given:c.given});
  if (!result.ok) return {disposition:"execution error", reason:result.error};
  c.rustMath = result.latex || result.formatted;
  // The source suite includes an author who returns a hand-written TeX
  // string. That test requires JS to reject a claimed worked calculation.
  if (typeof js.value === "string" && /^return\s*["']/.test(c.js)) {
    const check = readKey(c, "js", c.jsPlain);
    return {disposition:check.ok ? "control failure" : "negative control", reason:check.notes.join(" ")};
  }
  const start = c.code.lastIndexOf("; ") + 2;
  const witness = witnesses.get(c.code.slice(start));
  let jsKey = false, reason = "";
  for (const answer of new Set([c.jsPlain, c.jsMath])) {
    const left = readKey(c, "js", answer);
    if (!left.ok) {
      if (!jsKey) reason = left.notes.join(" ");
      continue;
    }
    jsKey = true;
    const right = readKey(c, "dsl", answer);
    if (right.ok) {
      if (witness) return {disposition:"witness failure", reason:"Accepted a simplification that changes real inputs."};
      return {disposition:"shared key", matchingKey:answer};
    }
    reason = right.notes.join(" ");
  }
  if (witness && jsKey) return domainCheck(c,witness,c.code.slice(0,start));
  return {disposition:jsKey ? "review output" : "review JS key", reason};
}

const seen = new Set(), cases = [], counts = {};
for (const c of programs(suite)) {
  if (seen.has(c.js)) continue;
  seen.add(c.js);
  const verdict = audit(c);
  counts[verdict.disposition] = (counts[verdict.disposition] || 0) + 1;
  cases.push({...c, ...verdict});
}

const args = process.argv.slice(2);
if (args.length) {
  if (args.length !== 2 || args[0] !== "--out") throw new Error("Usage: node tools/function_parity.mjs [--out DIRECTORY]");
  const out = args[1];
  mkdirSync(out, {recursive:true});
  const hashes = {};
  for (const file of ["web/core.js", "web/wasm/math_engine.wasm", "web/test/functions.test.mjs", "src/math_engine.mjs", "tools/function_parity.mjs", "tools/function_domains.mjs"]) {
    hashes[file] = createHash("sha256").update(readFileSync(new URL("../" + file, import.meta.url))).digest("hex");
  }
  writeFileSync(join(out,"functions.json"), JSON.stringify({hashes, counts, cases},null,2) + "\n");
  const fields = ["line","disposition","js","code","given","jsPlain","jsMath","rustMath","matchingKey","witness","reason"];
  const quoted = value => '"' + String(value ?? "").replaceAll('"','""') + '"';
  const rows = cases.map(c => fields.map(k => quoted(k === "given" ? JSON.stringify(c[k]) : c[k])).join(","));
  writeFileSync(join(out,"functions.csv"), "\uFEFF" + [fields.join(","), ...rows].join("\r\n") + "\r\n");
}
console.log(cases.length, "programs", JSON.stringify(counts));
const failed = cases.filter(c => !["shared key","negative control","different domains"].includes(c.disposition));
for (const c of failed) console.error(c.line, c.disposition, c.reason?.slice(0,150));
if (!cases.length || failed.length) process.exitCode = 1;

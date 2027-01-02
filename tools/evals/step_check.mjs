import { readFileSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadMathEngineWasm } from "../../src/math_engine.mjs";

const kit = await loadMathEngineWasm();
const here = dirname(fileURLToPath(import.meta.url));

function normalize(s) {
  let out = s
    .replace(/[−–]/g, "-")
    .replace(/[×·]/g, "*")
    .replace(/÷/g, "/")
    .replace(/≤/g, "<=")
    .replace(/≥/g, ">=")
    .replace(/²/g, "^2").replace(/³/g, "^3").replace(/⁴/g, "^4")
    .replace(/½/g, "(1/2)").replace(/¼/g, "(1/4)").replace(/¾/g, "(3/4)")
    .replace(/\$/g, "")
    .replace(/\\left|\\right/g, "")
    .replace(/\\[,;!]/g, "")
    .replace(/\\dfrac/g, "\\frac").replace(/\\tfrac/g, "\\frac")
    .replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g, "($1)/($2)")
    .replace(/\\sqrt\{([^{}]*)\}/g, "sqrt($1)")
    .replace(/\\pi/g, "PI")
    .replace(/\u00a0/g, " ")
    .replace(/√\s*\(([^()]*)\)/g, "sqrt($1)")
    .replace(/√\s*(\d+(?:\.\d+)?)/g, "sqrt($1)")
    .replace(/(\d+(?:\.\d+)?)\s*°/g, "$1")
    .replace(/≈/g, "=")
    .replace(/(\d+(?:\.\d+)?)\s*%/g, "($1 / 100)")
    .replace(/(^|[\s(=+\-*/,])(\d+)\s+(\d+)\/(\d+)(?=$|[\s),=+\-*/])/g, "$1($2 + $3/$4)")
    .replace(/(\d)(?![eE][+-]?\d)([a-zA-Z])/g, "$1 * $2")
    .trim();
  return out;
}

function stripNote(s) {
  // remove a trailing parenthetical prose note such as "(regroup 10 ones as 1 ten)"
  return s.replace(/\s*\([^()]*[a-zA-Z]{2,}[^()]*\)\s*$/, "").trim();
}

function cleanSide(s) {
  const t = stripNote(String(s).trim());
  return stripNote(normalize(t));
}

function stripUnit(s) {
  return s.replace(/\s+(?:square units?|cubic units?|units?|cm|mm|km|m|ft|in|kg|g|mg|ml|L|s|min|h|hr|hours?|minutes?|seconds?|days?|dollars?)\s*$/i, "").trim();
}
function evalExpr(expr) {
  const e = normalize(expr);
  if (!e) return { ok: false, error: "empty" };
  let r = kit.evalDsl(e, {});
  if (!r.ok && stripNote(e) !== e) r = kit.evalDsl(stripNote(e), {});
  if (!r.ok && stripUnit(stripNote(e)) !== stripNote(e)) r = kit.evalDsl(stripUnit(stripNote(e)), {});
  return r;
}

function splitRelation(part) {
  // returns {op, sides} for =, >, <, <=, >=; ignores ==, !=, =>
  const m = part.match(/<=|>=|[=<>]/);
  if (!m) return null;
  if (m[0] === "=" && part[m.index + 1] === "=") return null;
  return { op: m[0], index: m.index };
}

function splitChains(part) {
  // split equality chain a = b = c on standalone = signs
  const out = [];
  let rest = part;
  let guard = 0;
  while (guard++ < 10) {
    const m = rest.match(/(?<![<>!=])=(?![=>])/);
    if (!m) { out.push(rest); break; }
    out.push(rest.slice(0, m.index));
    rest = rest.slice(m.index + 1);
  }
  return out.map(s => s.trim()).filter(s => s.length);
}

function classifyPart(part) {
  const p = part.trim();
  if (!p) return { status: "empty" };
  if (/^[a-zA-Z ]+$/.test(p) && p.split(" ").length >= 2) return { status: "text" };
  if (/^(no solution|no real solution|impossible|none|undefined|infinite|all real numbers|no|yes)$/i.test(p)) return { status: "text" };
  if (/[′']/.test(p) && /\b[a-zA-Z]\s*[′']\s*\(/.test(p)) return { status: "symbolic" };
  const rel = splitRelation(p);
  if (rel) {
    if (rel.op === "=") {
      const sides = splitChains(p);
      if (sides.length < 2) return { status: "refused", reason: "empty side" };
      const results = sides.map(evalExpr);
      if (results.some(r => !r.ok && /unknown identifier|unknown function|unexpected character/.test(r.error || ""))) return { status: "symbolic" };
      if (results.some(r => !r.ok)) return { status: "refused", reason: results.find(r => !r.ok).error };
      // check all sides equal to the first
      const clean = sides.map(cleanSide);
      for (let i = 1; i < sides.length; i++) {
        const chk = evalExpr(`(${clean[0]}) == (${clean[i]})`);
        if (!chk.ok) return { status: "refused", reason: chk.error };
        if (chk.value?.kind !== "bool") return { status: "refused", reason: "not bool" };
        if (chk.value?.value !== true) return { status: "false", detail: `${sides[0]} = ${sides[i]}` };
      }
      const sideVals = clean.map(s => { const r = evalExpr(s); return r.ok ? r.formatted : null; }).filter(Boolean);
      return { status: "true", sideVals };
    }
    // chained comparison: split into adjacent pairs
    const cmpOps = p.match(/<=|>=|[<>]/g) || [];
    if (cmpOps.length > 1) {
      const segs = p.split(/<=|>=|[<>]/).map(cleanSide);
      const ops = p.match(/<=|>=|[<>]/g);
      for (let i = 0; i < ops.length; i++) {
        const chk = evalExpr(`(${segs[i]}) ${ops[i]} (${segs[i + 1]})`);
        if (!chk.ok) {
          if (/unknown identifier/.test(chk.error || "")) return { status: "symbolic" };
          return { status: "refused", reason: chk.error };
        }
        if (chk.value?.kind !== "bool") return { status: "refused", reason: "not bool" };
        if (chk.value?.value !== true) return { status: "false", detail: `${segs[i]} ${ops[i]} ${segs[i + 1]}` };
      }
      return { status: "true" };
    }
    // comparison
    const chk = evalExpr(p);
    if (!chk.ok) {
      if (/unknown identifier|unknown function|unexpected character/.test(chk.error || "")) return { status: "symbolic" };
      return { status: "refused", reason: chk.error };
    }
    if (chk.value?.kind !== "bool") return { status: "refused", reason: "not bool" };
    return { status: chk.value?.value === true ? "true" : "false" };
  }
  // bare expression or "a and b" list
  const parts = p.split(/,|\s+and\s+/i).map(s => s.trim()).filter(Boolean);
  if (parts.length > 1) {
    const rs = parts.map(evalExpr);
    if (rs.every(r => r.ok)) return { status: "computed", values: rs.map(r => r.formatted) };
    if (rs.some(r => !r.ok && /unknown identifier/.test(r.error || ""))) return { status: "symbolic" };
    return { status: "refused", reason: rs.find(r => !r.ok).error };
  }
  const r = evalExpr(p);
  if (r.ok) return { status: "computed", value: r.formatted, kind: r.value?.kind };
  if (/unknown identifier|unknown function|unexpected character/.test(r.error || "")) return { status: "symbolic" };
  if (/\b(tenths?|hundredths?|thousandths?|tens|ones|hundreds|thousands|appears|left|remainder|regroup|borrow|carry)\b/i.test(p)) return { status: "words" };
  return { status: "refused", reason: r.error };
}

function classifyStep(math) {
  const parts = math.split(/,?\s+so\s+/).map(s => s.trim()).filter(Boolean);
  const results = parts.map(classifyPart);
  // aggregate
  const statuses = results.map(r => r.status);
  if (statuses.includes("false")) return { status: "false", parts: results };
  if (statuses.includes("refused")) return { status: "refused", parts: results };
  if (statuses.includes("symbolic")) return { status: "symbolic", parts: results };
  if (statuses.includes("true")) return { status: "true", parts: results };
  if (statuses.includes("computed")) return { status: "computed", parts: results };
  if (statuses.includes("words")) return { status: "words", parts: results };
  if (statuses.includes("text")) return { status: "text", parts: results };
  return { status: "refused", parts: results };
}

function lastValueExpr(math) {
  const parts = math.split(/,?\s+so\s+/).map(s => s.trim()).filter(Boolean);
  const p = parts[parts.length - 1];
  if (!p) return null;
  const rel = splitRelation(p);
  if (rel) {
    if (rel.op === "=") {
      const sides = splitChains(p);
      const last = sides[sides.length - 1];
      // "x = 10" -> right side; "3+1=4" -> right side
      return last ? cleanSide(last) : null;
    }
    return null;
  }
  const items = p.split(/\s+and\s+/i).map(s => s.trim()).filter(Boolean);
  return items[items.length - 1] ? cleanSide(items[items.length - 1]) : null;
}

function normalizeAnswer(a) {
  return normalize(a)
    .replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g, "($1)/($2)")
    .replace(/\{/g, "[").replace(/\}/g, "]");
}

function extractFinalValue(steps) {
  if (!Array.isArray(steps) || !steps.length) return null;
  const last = steps[steps.length - 1];
  const lastParts = String(last).split(/,?\s+so\s+/).map(s => s.trim()).filter(Boolean);
  const lastPart = lastParts[lastParts.length - 1] || "";
  const lastRel = splitRelation(lastPart);
  if (lastRel && lastRel.op === "=") {
    const lastSides = splitChains(lastPart);
    const isNumericCheck =
      lastSides.length >= 2 &&
      lastSides.every(side => !/[a-zA-Z]/.test(stripNote(side))) &&
      classifyPart(lastPart).status === "true";
    if (isNumericCheck) {
      const exprSides = lastSides.filter(side => /[+\-*/×·÷^()]/.test(stripNote(side)));
      const checkSides = exprSides.length ? exprSides : lastSides;
      for (let i = steps.length - 2; i >= 0; i--) {
        const prevParts = String(steps[i]).split(/,?\s+so\s+/).map(s => s.trim()).filter(Boolean);
        for (let j = prevParts.length - 1; j >= 0; j--) {
          const prevRel = splitRelation(prevParts[j]);
          if (!prevRel || prevRel.op !== "=") continue;
          const sides = splitChains(prevParts[j]);
          if (sides.length < 2) continue;
          let rawSide = null;
          if (/^[a-zA-Z]$/.test(sides[0].trim())) {
            rawSide = sides[sides.length - 1];
          } else if (/^[a-zA-Z]$/.test(sides[sides.length - 1].trim())) {
            rawSide = sides[0];
          }
          if (rawSide === null) continue;
          const candidate = cleanSide(rawSide);
          const evalCand = evalExpr(candidate);
          if (evalCand.ok && evalCand.value?.kind === "rational") {
            const rawToken = stripNote(rawSide).trim();
            const tokens = [String(evalCand.formatted), rawToken].filter(Boolean);
            const matched = tokens.some((tok) => {
              const esc = tok.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
              const re = new RegExp(`(?<![\\d.])${esc}(?![\\d.])`);
              return checkSides.some(side => re.test(side));
            });
            if (matched) {
              return candidate;
            }
          }
        }
      }
    }
  }
  return lastValueExpr(last);
}

export { classifyPart, classifyStep, extractFinalValue };

function isMainEntry() {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1]);
  } catch {
    return fileURLToPath(import.meta.url) === process.argv[1];
  }
}

if (isMainEntry()) {
  const inPath = process.argv[2] || join(here, "fixtures/k12_step_sample.json");
  const outPath = process.argv[3] || "";
  const rows = JSON.parse(readFileSync(inPath, "utf8"));
  const out = [];
  const counts = {};
  const byType = {};
  const rowSummary = { all_ok: 0, any_false: 0, any_refused: 0, any_symbolic: 0, no_steps: 0, final_match: 0, final_mismatch: 0, final_unjudged: 0 };
  for (const row of rows) {
    const stepResults = [];
    for (const math of row.steps) {
      const c = classifyStep(math);
      counts[c.status] = (counts[c.status] || 0) + 1;
      const bt = (byType[row.answer_type] ||= {});
      bt[c.status] = (bt[c.status] || 0) + 1;
      stepResults.push({ math, status: c.status, parts: c.parts });
    }
    // row-level
    if (!row.steps.length) rowSummary.no_steps++;
    else {
      const st = stepResults.map(s => s.status);
      if (st.some(s => s === "false")) rowSummary.any_false++;
      if (st.some(s => s === "refused")) rowSummary.any_refused++;
      if (st.some(s => s === "symbolic")) rowSummary.any_symbolic++;
      if (st.every(s => s === "true" || s === "computed" || s === "text" || s === "words")) rowSummary.all_ok++;
    }
    // final answer check
    let finalStatus = "unjudged";
    let anyMatch = "unjudged";
    const a = normalizeAnswer(row.answer);
    const candidates = [];
    for (const sr of stepResults) for (const p of sr.parts) {
      if (p.value) candidates.push(p.value);
      if (p.values) candidates.push(...p.values);
      if (p.sideVals) candidates.push(...p.sideVals);
    }
    if (row.steps.length && !["choice", "text", "time"].includes(row.answer_type)) {
      const lv = extractFinalValue(row.steps);
      if (lv) {
        candidates.push(lv);
        const chk = kit.evalDsl(`(${lv}) == (${a})`, {});
        if (chk.ok && chk.value?.kind === "bool") finalStatus = chk.value.value === true ? "match" : "mismatch";
      }
      for (const c of candidates) {
        const chk = kit.evalDsl(`(${c}) == (${a})`, {});
        if (chk.ok && chk.value?.kind === "bool") { anyMatch = chk.value.value === true ? "match" : "mismatch"; if (anyMatch === "match") break; }
      }
    }
    if (finalStatus === "match") rowSummary.final_match++;
    else if (finalStatus === "mismatch") rowSummary.final_mismatch++;
    else rowSummary.final_unjudged++;
    rowSummary["any_" + anyMatch] = (rowSummary["any_" + anyMatch] || 0) + 1;
    out.push({ question_id: row.question_id, answer_type: row.answer_type, strand: row.strand, grade_band: row.grade_band, answer: row.answer, steps: stepResults, final: finalStatus });
  }
  if (outPath) writeFileSync(outPath, JSON.stringify(out));
  console.log(JSON.stringify({ steps: counts, rows: rowSummary, byType }, null, 1));
}

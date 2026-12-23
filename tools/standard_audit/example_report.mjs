// What the shipped checker says of each problem in a reviewed pack, which proved checkers its check passed, and, with
// the answer box on (KIT_ANSWER_BOX=1), what its own grader says of each answer a student might type. The box is off
// by default (docs/architecture-tiers.md), and then no grade is asked. Nothing is judged here: examples.py reads it.
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import {loadMathEngineWasm, reportToKitResults} from "../../src/math_engine.mjs";
const req = createRequire(import.meta.url);
const Core = req("../../web/core.js");
const Grader = req("../../web/grader.js");
const wasm = await loadMathEngineWasm();
const answerBox = process.env.KIT_ANSWER_BOX === "1";

// {code: {pack, responses: {problem: {also: [...], avoid: [...]}}}}
const input = JSON.parse(readFileSync(0, "utf8"));
// The proved solver a check calls on a printed statement, asked again for its certificate. A statement it cannot certify,
// or one whose certificate disagrees with the check, names nothing.
// The same math as the page prints it: \\frac{5}{6} \\le x is 5/6<=x.
const plain = (text) => String(text).replace(/\\[dt]?frac\{([^{}]+)\}\{([^{}]+)\}/g, (_, a, b) => `${/^-?\w+$/.test(a) ? a : `(${a})`}/${b}`)
  .replace(/\\leq?\b/g, "<=").replace(/\\geq?\b/g, ">=").replace(/[{}\s]/g, "");
const printed = (problem) => Object.values(problem.text || {}).map(t => [...String(t).matchAll(/\\\((.*?)\\\)/g)].map(m => plain(m[1])));
const solved = (problem) => {
  const names = new Set();
  for (const [, operation, statement] of String(problem.check || "").matchAll(/\b(isolate|power_roots)\("([^"]+)"\)/g)) {
    if (!printed(problem).length || !printed(problem).every(t => t.includes(plain(statement)))) continue;
    const said = wasm.checkPackJson({checker: "dsl", langs: ["en"], problem: [{id: "s", math: {operation, statement}}]}).results?.[0];
    if (!said?.ok) continue;
    if (operation === "power_roots") {
      if (/^([A-Za-z]\^[23]=-?\d+|-?\d+=[A-Za-z]\^[23])$/.test(statement)) names.add("power_roots" + (said.derivation?.target === 0 ? "_zero" : ""));
      continue;
    }
    const d = said.derivation, own = said.linear_reader === "canonical" ? ["", "_compact"] : [""];
    const collects = d.outcome !== "isolated" || d.steps.some(s => ["simplify", "subtract_term"].includes(s.rule));
    const undone = d.steps.filter(s => ["add", "subtract", "multiply", "divide", "subtract_from"].includes(s.rule)).length;
    for (const end of own) {
      names.add("linear_solution" + end);
      if (collects) names.add("linear_both_sides" + end);
      else if (undone <= 2 && (d.input[1] === "=" || undone === 1)) names.add("linear_one_side" + end);
      if (d.shade) names.add("linear_ray" + end);
      if (d.shade && !collects && undone === 2) names.add("linear_two_step_ray" + end);
    }
  }
  return [...names].sort();
};
const output = {};
for (const [code, {pack, responses}] of Object.entries(input)) {
  const report = wasm.checkPackJson(pack);
  const results = JSON.parse(JSON.stringify(reportToKitResults(report, pack)));
  const language = (pack.langs || ["en"])[0];
  const problems = {};
  for (const raw of report.results) {
    const problem = (pack.problem || []).find(p => p.id === raw.id);
    const result = results.find(r => r.id === raw.id);
    const typed = responses[raw.id] || {also: [], avoid: []};
    const grade = said => {
      if (!problem || !result || !result.ok) return null;
      const item = Core.inLanguage(problem, language);
      return Grader.gradeTyped(item, said, {numbers: pack.numbers, language, sourceLanguage: language, result,
        letters: pack.letters}) || "notYet";
    };
    const each = list => Object.fromEntries(list.map(said => [said, grade(said)]));
    const answer = problem && Core.inLanguage(problem, language).answer;
    problems[raw.id] = {
      ok: raw.ok, errors: raw.errors || [], doubts: raw.doubts || [], computed: raw.computed ?? null,
      worked: raw.worked ?? null, kept: raw.kept || {},
      certified: [...(raw.certified || []), ...(raw.ok && problem ? solved(problem) : [])], response: (problem && problem.response) || null,
      answer: typeof answer === "string" ? answer : null, traps: raw.traps || [],
      grades: answerBox ? {
        answer: typeof answer === "string" ? grade(answer) : null,
        traps: each(raw.traps || []), also: each(typed.also), avoid: each(typed.avoid),
      } : null,
    };
  }
  output[code] = {ok: report.ok, schema: report.schema_errors || [], problems};
}
process.stdout.write(JSON.stringify(output));

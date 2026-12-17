// What the shipped checker says of each problem in a reviewed pack, which proved checkers its check passed, and, with
// the answer box on (KIT_ANSWER_BOX=1), what its own grader says of each answer a student might type. The box is off
// by default (docs/architecture-tiers.md), and then no grade is asked. Nothing is judged here: examples.py reads it.
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import {loadMathEngineWasm, reportToKitResults} from "../../src/math_engine.mjs";
const Core = createRequire(import.meta.url)("../../web/core.js");
const wasm = await loadMathEngineWasm();
const answerBox = process.env.KIT_ANSWER_BOX === "1";

// {code: {pack, responses: {problem: {also: [...], avoid: [...]}}}}
const input = JSON.parse(readFileSync(0, "utf8"));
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
      return Core.gradeTyped(item, said, {numbers: pack.numbers, language, sourceLanguage: language, result,
        letters: pack.letters}) || "notYet";
    };
    const each = list => Object.fromEntries(list.map(said => [said, grade(said)]));
    const answer = problem && Core.inLanguage(problem, language).answer;
    problems[raw.id] = {
      ok: raw.ok, errors: raw.errors || [], doubts: raw.doubts || [], computed: raw.computed ?? null,
      certified: raw.certified || [], response: (problem && problem.response) || null,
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

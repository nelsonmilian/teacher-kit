// Check each case with the math engine, then, with the answer box on (KIT_ANSWER_BOX=1), feed the serialized result
// to the same grader the box calls. The box is off by default (docs/architecture-tiers.md), and then no grade is asked.
// No trusted answer is taken from the engine.
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import {loadMathEngineWasm, reportToKitResults} from "../src/math_engine.mjs";
const Grader = createRequire(import.meta.url)("../web/grader.js");
const wasm = await loadMathEngineWasm();
const answerBox = process.env.KIT_ANSWER_BOX === "1";

function verify(c) {
  const item = {id: "verify", form: c.form, text: {en: c.prompt}, answer: c.answer, check: c.dsl};
  if (c.show) item.show_as = c.show;
  if (c.given) item.given = JSON.parse(c.given);
  if (c.rule) {
    const [kind, part1, part2, part3] = c.rule.split(":");
    item.response = kind === "simplified" ? {kind:"fraction", simplified:true} : {kind};
    if (kind === "isolated") item.response.variable = part1;
    else if (kind === "equation") {
      if (part1) item.response.form = part1;
      if (part2) item.response.variable = part2;
      if (part3) item.response.side = part3;
    } else if (part1) item.response.figures = Number(part1);
  }
  function check(answer) {
    const pack = {checker: "dsl", langs:["en"], problem:[{...item, answer}]};
    const rawReport = wasm.checkPackJson(pack);
    const results = reportToKitResults(rawReport);
    if (results.length !== 1 || results[0].id !== item.id) {
      throw new Error(results.flatMap(r => r.notes || []).join(" ") || "No individual result");
    }
    const raw = (rawReport.results || []).find(r => r.id === item.id) || {};
    return {
      result: JSON.parse(JSON.stringify(results[0])),
      worked: raw.worked ?? null,
      certified: raw.certified || [],
      computed: raw.computed ?? null,
    };
  }
  const checked = check(c.answer);
  const result = checked.result;
  const grade = s => Grader.gradeTyped(item, s, {language:"en", sourceLanguage:"en", result});
  const tests = {
    key: result.ok === true,
    clean: !result.doubts?.length && !result.notes?.length,
    wrongKey: check(c.reject).result.ok === false,
  };
  if (answerBox) {
    tests.accepted = grade(c.answer) === "right";
    tests.rejected = grade(c.reject) === "notYet";
  }
  const notes = [...(result.notes || []), ...(result.doubts || [])];
  function responses(inputs, accepts) {
    const failures = inputs.split("¦").filter(s => {
      const outcome = grade(s);
      return accepts ? outcome !== "right" :
        !["notYet", "fraction", "mixed", "decimal", "scientific", "simplify", "denominator", "expanded", "factored", "isolated", "equation"].includes(outcome);
    });
    if (failures.length) notes.push("Unexpected grade for " + failures.join(" / "));
    return !failures.length;
  }
  if (answerBox && c.also) tests.equivalent = responses(c.also, true);
  if (answerBox && c.avoid) tests.exclusions = responses(c.avoid, false);
  const broken = Object.keys(tests).filter(k => !tests[k]);
  if (broken.length) notes.unshift("Failed " + broken.join(", "));
  return {
    ...tests,
    pass: broken.length === 0,
    notes,
    worked: checked.worked,
    certified: checked.certified,
    computed: checked.computed,
  };
}

function attempt(c) {
  try {
    return verify(c);
  } catch (error) {
    return {pass:false, notes:[String(error.message || error)]};
  }
}

const output = JSON.parse(readFileSync(0, "utf8")).map(c => {
  if (c.review && !c.dsl) return {state:"review"};
  const rust = attempt(c);
  return {rust, state: rust.pass ? "pass" : "failed"};
});
process.stdout.write(JSON.stringify(output));

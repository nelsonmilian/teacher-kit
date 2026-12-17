// Compare the two real problem checkers, then, with the answer box on (KIT_ANSWER_BOX=1), feed serialized results to
// the same grader the box calls. The box is off by default (docs/architecture-tiers.md), and then no grade is asked.
// No trusted answer is taken from an engine.
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import {loadMathEngineWasm, reportToKitResults} from "../src/math_engine.mjs";
const Core = createRequire(import.meta.url)("../web/core.js");
const wasm = await loadMathEngineWasm();
const answerBox = process.env.KIT_ANSWER_BOX === "1";

function verify(c, checker) {
  const js = checker === "js";
  const item = {
    id: "verify", form: c.form, text: {en: c.prompt}, answer: c.answer,
    check: js ? "return " + c.js + ";" : c.dsl,
  };
  if (c.show) item.show_as = c.show;
  if (c.given) item.given = JSON.parse(c.given);
  if (c.rule) {
    const [kind, figures] = c.rule.split(":");
    item.response = kind === "simplified" ? {kind:"fraction", simplified:true} : {kind};
    if (kind === "isolated") item.response.variable = figures;
    else if (figures) item.response.figures = Number(figures);
  }
  function check(answer) {
    const pack = {checker, langs:["en"], problem:[{...item, answer}]};
    const results = js ? Core.checkPack(pack) : reportToKitResults(wasm.checkPackJson(pack));
    if (results.length !== 1 || results[0].id !== item.id) {
      throw new Error(results.flatMap(r => r.notes || []).join(" ") || "No individual result");
    }
    return JSON.parse(JSON.stringify(results[0]));
  }
  const result = check(c.answer);
  const grade = s => Core.gradeTyped(item, s, {language:"en", sourceLanguage:"en", result});
  const tests = {
    key: result.ok === true,
    clean: !result.doubts?.length && !result.notes?.length,
    wrongKey: check(c.reject).ok === false,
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
        !["notYet", "fraction", "mixed", "decimal", "scientific", "simplify", "denominator", "expanded", "factored", "isolated"].includes(outcome);
    });
    if (failures.length) notes.push("Unexpected grade for " + failures.join(" / "));
    return !failures.length;
  }
  if (answerBox && c.also) tests.equivalent = responses(c.also, true);
  if (answerBox && c.avoid) tests.exclusions = responses(c.avoid, false);
  const broken = Object.keys(tests).filter(k => !tests[k]);
  if (broken.length) notes.unshift("Failed " + broken.join(", "));
  return {...tests, pass: broken.length === 0, notes};
}

function attempt(c, checker) {
  try {
    return verify(c, checker);
  } catch (error) {
    return {pass:false, notes:[String(error.message || error)]};
  }
}

const output = JSON.parse(readFileSync(0, "utf8")).map(c => {
  if (c.review && !c.js) return {state:"review"};
  const js = attempt(c,"js"), rust = attempt(c,"dsl");
  return {jsCheck:js, rust, state:js.pass ? rust.pass ? "both" : "js" : rust.pass ? "rust" : "failed"};
});
process.stdout.write(JSON.stringify(output));

import test from "node:test";
import assert from "node:assert/strict";
import { loadMathEngineWasm, reportToKitResults } from "../../src/math_engine.mjs";
import Core from "../core.js";

const kit = await loadMathEngineWasm();
const reverse = {"<": ">", "<=": ">=", ">": "<", ">=": "<="};

function verified(statement, prompt = "symbols") {
  const math = {operation: "isolate", statement, prompt, graph: true};
  const problem = {id: "bound", level: "practice", form: "direct", math};
  const pack = {checker: "dsl", langs: ["en", "es"], problem: [problem]};
  const report = kit.checkPackJson(pack);
  assert.equal(report.ok, true, JSON.stringify(report));
  const {derivation, lesson} = report.results[0];
  Object.assign(problem, lesson);
  const rechecked = kit.checkPackJson(pack);
  assert.equal(rechecked.ok, true, JSON.stringify(rechecked));
  const result = JSON.parse(JSON.stringify(reportToKitResults(rechecked, pack)[0]));
  assert.deepEqual(result.derivation, derivation, statement);
  const grade = (answer, extra) => Core.gradeTyped(problem, answer, {result, ...extra});
  return {derivation, lesson, grade, pack};
}

test("all four two-step inequality forms give a checked comparison and a matching graph", () => {
  // Derive the expected bounds by hand at r=1. Each +/- pair includes a negative coefficient.
  const cases = [
    ["-2x+4", "3/2", true, ["subtract", "divide"]],
    ["2x-4", "5/2", false, ["add", "divide"]],
    ["-2(x+4)", "-9/2", true, ["divide", "subtract"]],
    ["2(x-4)", "9/2", false, ["divide", "add"]],
    ["(((-2/1)*x)+(4/1))", "3/2", true, ["subtract", "divide"]],
    ["((2/1)*(x-(4/1)))", "9/2", false, ["divide", "add"]],
  ];
  for (const [expr, bound, negative, rules] of cases) {
    for (const op of Object.keys(reverse)) for (const right of [false,true]) {
      const r = expr.startsWith("((") ? "(1/1)" : "1";
      const statement = right ? r+op+expr : expr+op+r;
      const {derivation: d, lesson, grade} = verified(statement);
      const sign = negative !== right ? reverse[op] : op;
      const shade = [bound, sign.startsWith("<") ? "left" : "right", sign.endsWith("=") ? "closed" : "open"];
      assert.equal(Object.hasOwn(d, "benchmark"), false);
      assert.deepEqual(d.steps.map(s => s.rule), right ? ["swap", ...rules] : rules, statement);
      assert.deepEqual(d.steps.at(-1).after, ["x", sign, bound], statement);
      assert.deepEqual(d.shade, shade);
      assert.deepEqual(lesson.key_figure.shade, [shade]);
      assert.match(lesson.text.en, /number line/);
      assert.match(lesson.text.es, /recta numérica/);
      assert.equal(kit.verifyLinear(statement,d).ok,true);
      assert.equal(grade("x"+sign+bound,{shade}),"right");
      assert.equal(grade(bound+reverse[sign]+"x",{shade}),"right");
      assert.equal(grade("x"+sign+bound,{}),"graph");
      assert.equal(grade("x"+sign+bound,{shade:[bound,shade[1],shade[2]==="open"?"closed":"open"]}),"graph");
      assert.equal(grade("x"+reverse[sign]+bound,{shade}),"notYet");
    }
  }
});

test("the graph, original words, scope and trace stay bound to the two-step assignment", () => {
  const statement = "1/2>=-2/3*(x-1)";
  const {derivation: d, lesson, grade, pack} = verified(statement, "words");
  const shade = ["1/4","right","closed"];
  const model = "-2/3*(x-1)<=1/2";
  assert.deepEqual(d.shade,shade);
  assert.equal(grade("x>=1/4",{shade,model}),"right");
  assert.equal(grade("x>=1/4",{shade,model:"-2/3*x-1<=1/2"}),"model");
  assert.equal(grade("x>=1/4",{model,shade:["1/4","left","closed"]}),"graph");
  assert.match(lesson.solution.en.join(" "),/reverse the inequality/i);
  const tampered = structuredClone(d);
  tampered.steps[1].after[1] = "<=";
  assert.equal(kit.verifyLinear(statement,tampered).ok,false);
  for (const change of [
    p => p.key_figure.shade[0][2] = "open",
    p => p.math.graph = false,
    p => p.math.statement = "1/2>=-2/3*x-1",
  ]) {
    const copy = structuredClone(pack);
    change(copy.problem[0]);
    assert.equal(kit.checkPackJson(copy).ok,false,String(change));
  }
  // A standard's code, on the lesson or the pack, never reaches the engine: it is refused by name.
  for (const change of [p => p.problem[0].math.benchmark = "MA.7.AR.2.1", p => p.benchmarks = ["MA.7.AR.2.2"]]) {
    const copy = structuredClone(pack);
    change(copy);
    const report = kit.checkPackJson(copy);
    assert.equal(report.ok,false,String(change));
    assert.match(report.schema_errors.join(" "),/benchmark/,String(change));
  }
  // The graph is the lesson's to draw or not: the math is the same either way, and only stories need an equation.
  const plain = kit.linearLesson("3x+2<5"), drawn = kit.linearLesson("3x+2<5",{graph:true});
  assert.equal(plain.ok && drawn.ok,true);
  assert.deepEqual(plain.derivation,drawn.derivation);
  assert.deepEqual(kit.linearLesson("3x+2<5",{graph:false}),plain);
  for (const options of [{graph:true,prompt:"tickets"},{graph:true,prompt:"temperature"}]) {
    assert.equal(kit.linearLesson("3x+2<5",options).ok,false,JSON.stringify(options));
  }
  // An equation has no ray, and a statement that cancels at once has no step to show.
  for (const input of ["2x+3=5", "0x+1<2"]) {
    assert.equal(kit.linearLesson(input,{graph:true}).ok,false,input);
  }
  for (const [input, answer] of [["x+1<2","x < 1"], ["x+1+2<3","x < 0"], ["2x+1<3x+1","x > 0"]]) {
    const r = kit.linearLesson(input,{graph:true});
    assert.equal(r.ok,true,input);
    assert.equal(r.lesson.answer,answer,input);
  }
});

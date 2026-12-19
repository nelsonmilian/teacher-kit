import test from "node:test";
import assert from "node:assert/strict";
import {kit, exercise, runGrid} from "./power_roots_grid.mjs";

test("every square target 0..225 and cube target -125..125, both orders, including nonperfect powers",()=>{
  runGrid();
});

test("closed radical expressions are compared exactly and a solution set needs every sign",()=>{
  for (const [statement,valid,wrong] of [
    ["x² = 12",["±sqrt(12)", "±2√3","-2*sqrt(3),2*sqrt(3)","±\\sqrt{12}"],
      ["-2√3","√12","±3.4641016151377544","±√12.000000000000001","±√(-12)","±√x"]],
    ["-16 = z³",["root(-16,3)","-2∛2","-∛16","cbrt(-16)","\\sqrt[3]{-16}"],
      ["∛16","±2∛2","-2.5198420997897464","∛(-15.999999999999999)","z³=-16"]],
    ["y^2=9",["±3","-3,3","±√9","{3, -3}"],["3,3","-3","±√8","±2.9999999999999999"]],
    ["x^3=0",["0","∛0"],["0, 0","±0","0,0,0","0/0"]],
  ]) {
    const {right}=exercise(statement);
    for(const answer of valid) assert.ok(right(answer),statement+" needs "+answer);
    for(const answer of wrong) assert.ok(!right(answer),statement+" accepted "+answer);
  }
});

test("the lesson explains every extracted factor and keeps negative cube signs",()=>{
  for (const [statement,product,simplified] of [
    ["x^2=12","12 = 2^2", "2\\sqrt{3}"],
    ["-16=t^3","-16 = (-2)^3", "-2\\sqrt[3]{2}"],
    ["z^2=72","72 = 6^2", "6\\sqrt{2}"],
    ["w^3=108","108 = 3^3", "3\\sqrt[3]{4}"],
  ]) {
    const {problem,pack}=exercise(statement);
    for (const lang of ["en","es"]) {
      const factor=problem.solution[lang].find(line=>line.includes(product));
      assert.ok(factor?.includes(simplified),JSON.stringify(problem.solution[lang]));
    }
    const steps = problem.solution.en;
    steps[steps.findIndex(line=>line.includes(product))]="Guess the simplified radical.";
    assert.equal(kit.checkPackJson(pack).ok,false);
  }
});

test("exact grading at the target limit and across the thousands separator",()=>{
  for (const [statement,correct,wrong] of [
    ["4294967295=X^2","±√4294967295","±65536"],
    ["Y^3=4294967295","∛4294967295","1625"],
    ["-4294967295=t^3","-∛4294967295","∛4294967295"],
    ["x^2=1000000","-1000, 1000","1000"],
    ["x^2=4294836225","±65535","-65535"],
    ["-4291015625=x^3","-1625","1625"],
  ]) {
    const {problem,right}=exercise(statement);
    assert.ok(right(problem.answer),statement+" printed "+problem.answer);
    assert.ok(right(correct),statement+" needs "+correct);
    assert.ok(!right(wrong),statement+" accepted "+wrong);
    const [left] = statement.split("=");
    assert.ok(problem.text.en.includes(left+" = "),problem.text.en);
    assert.ok(problem.text.es.includes(left+" = "),problem.text.es);
  }
});

test("an exact answer cannot replace the assigned equation, domain, wording or set",()=>{
  const {pack}=exercise("x^2=25");
  for(const edit of [
    p=>p.answer="5",p=>p.answer="3,-3",p=>p.check='power_roots("x^2=9")',
    p=>p.math.statement="z^2=25",p=>p.math.domain="positive",p=>p.math.variable="t",
    p=>p.text.en="Find only the positive solution.",p=>p.solution.es[0]="Usa un solo signo.",
    p=>p.response.kind="list",p=>p.math.steps=[],
  ]){
    const copy=structuredClone(pack);
    edit(copy.problem[0]);
    assert.equal(kit.checkPackJson(copy).ok,false,String(edit));
  }
  assert.equal(kit.checkPackJson({...pack,letters:{x:"positive"}}).ok,false);
  // A standard's code, on the lesson or the pack, never reaches the engine: it is refused by name.
  const coded=structuredClone(pack);
  coded.problem[0].math.benchmark="MA.8.AR.2.1";
  for(const sent of [coded,{...pack,benchmarks:["MA.8.AR.2.2"]}]){
    const report=kit.checkPackJson(sent);
    assert.equal(report.ok,false);
    assert.match(report.schema_errors.join(" "),/benchmark/);
  }
  assert.equal(kit.checkPackJson({...pack,checker:"js"}).ok,false);
  for(const statement of ["x^2=-2","x^3=1/2","x^4=16","x+1=2","x^3=1 2","x^2=4294967296","x^2=y^2"]){
    assert.equal(kit.powerLesson(statement).ok,false,statement);
  }
  for(const options of [{statement:"x^2=9"},{operation:"isolate"},{graph:true},{prompt:"tickets"},{lang:"zh"}]){
    assert.equal(kit.powerLesson("x^2=25",options).ok,false,JSON.stringify(options));
  }
});

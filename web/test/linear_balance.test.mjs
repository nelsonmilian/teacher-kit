import test from "node:test";
import assert from "node:assert/strict";
import { wasm as kit, reportToKitResults } from "./helpers.mjs";
import Grader from "../grader.js";

function exercise(statement) {
  const math = {operation: "isolate", statement};
  const problem = {id:"balance", level:"practice", form:"direct", math};
  const pack = {checker:"dsl", langs:["en","es"], problem:[problem]};
  const report = kit.checkPackJson(pack);
  assert.equal(report.ok, true, JSON.stringify(report));
  Object.assign(problem, report.results[0].lesson);
  const recheck = kit.checkPackJson(pack);
  assert.equal(recheck.ok, true, JSON.stringify(recheck));
  const result = JSON.parse(JSON.stringify(reportToKitResults(recheck,pack)[0]));
  assert.equal(Object.hasOwn(result.derivation, "benchmark"), false);
  return {pack, problem, d:result.derivation, grade: text => Grader.gradeTyped(problem,text,{result})};
}

test("multi-step equations include either sign, grouped or repeated terms, and exact fractions", () => {
  for (const [statement,answer] of [
    ["3x+2=5x+6","x = -2"], ["5x+6=3x+2","x = -2"], ["3(x+1)+5=2(x-2)","x = -12"],
    ["-3(t-2)=-3/2*t+4","t = 4/3"], ["2x+1=x+3","x = 2"], ["4x-3=3x","x = 3"],
    ["4x=2x+1","x = 1/2"], ["(2x+3)/4=x/3-5","x = -69/2"],
    ["x+x+3=9","x = 3"], ["3x+4-2=9","x = 7/3"], ["2x+1=3(x+x)-7","x = 2"],
  ]) {
    const {problem, d, grade} = exercise(statement);
    assert.equal(problem.answer,answer,statement);
    assert.equal(d.outcome,"isolated");
    assert.equal(d.shade,null);
    assert.equal(kit.verifyLinear(statement,d).ok,true);
    assert.equal(grade(answer),"right");
    assert.notEqual(grade(statement),"right");
    assert.match(problem.solution.en.join(" "),/substitution/);
    assert.match(problem.solution.es.join(" "),/sustituyendo/);
  }
});

test("subtracting a variable term is replayed on both sides and bound to the assignment", () => {
  const statement = "3x+2=5x+6";
  const {d, problem, pack} = exercise(statement);
  assert.deepEqual(d.steps, [
    {rule:"subtract_term",operand:"5",after:["-2x + 2","=","6"]},
    {rule:"subtract",operand:"2",after:["-2x","=","4"]},
    {rule:"divide",operand:"-2",after:["x","=","-2"]},
  ]);
  assert.match(problem.solution.en[0],/5x/);
  assert.match(problem.solution.es[0],/5x/);
  for (const edit of [
    s => s[0].operand = "4", s => s[0].rule = "subtract",
    s => s[0].after[2] = "5x+6", s => s[1].after[0] = "-x",
    s => s[0].after[1] = "<", s => s.shift(),
  ]) {
    const copy = structuredClone(d);
    edit(copy.steps);
    assert.equal(kit.verifyLinear(statement,copy).ok,false,String(edit));
    assert.equal(kit.linearLesson(statement,{steps:copy.steps}).ok,false,String(edit));
  }
  assert.equal(kit.verifyLinear("4x+2=6x+6",d).ok,false);
  pack.problem[0].solution.es[0]="Resta 4x.";
  assert.equal(kit.checkPackJson(pack).ok,false);
});

test("an independently proposed route must justify every line, even when its answer is correct", () => {
  const statement="3(x+1)=2x+5";
  const {d} = exercise(statement);
  const route=[
    {rule:"simplify",operand:null,after:["3x+3","=","2x+5"]},
    {rule:"swap",operand:null,after:["2x+5","=","3x+3"]},
    {rule:"subtract_term",operand:"2",after:["5","=","x+3"]},
    {rule:"add",operand:"1",after:["6","=","x+4"]},
    {rule:"subtract_from",operand:"4",after:["-2","=","-x"]},
    {rule:"multiply",operand:"-3",after:["6","=","3x"]},
    {rule:"divide",operand:"3",after:["2","=","x"]},
    {rule:"swap",operand:null,after:["x","=","2"]},
  ];
  function verify(steps) { return kit.verifyLinear(statement,{...d,steps}).ok; }
  assert.ok(verify(route));
  assert.ok(kit.linearLesson(statement,{steps:route}).ok);
  for (let i=0; i<route.length; ++i) {
    for (const [column,bad] of [[0,"x+100"],[1,"<="],[2,"99"]]) {
      const steps=structuredClone(route);
      steps[i].after[column]=bad;
      assert.ok(!verify(steps),route[i].rule+" column "+column);
    }
    const changed=structuredClone(route);
    changed[i].operand="0";
    assert.ok(!verify(changed),route[i].rule+" invalid operand");
  }
  assert.ok(!verify([{rule:"multiply",operand:"0",after:["0","=","0"]},...route]));
  assert.ok(!verify([...route,...route,...route]));
});

test("equal coefficients teach and grade all values and no values without dividing by zero", () => {
  for (const [statement,outcome,answer,wrong] of [
    ["2(x+1)=2x+2","all","(-∞, ∞)","∅"], ["2(x+1)=2x+3","empty","∅","(-∞, ∞)"],
    ["3x-2x+5=x+5","all","(-∞, ∞)","∅"], ["-3x+1=-3x-1","empty","∅","(-∞, ∞)"],
  ]) {
    const {problem,d,grade}=exercise(statement);
    assert.equal(d.outcome,outcome);
    assert.equal(problem.answer,answer);
    assert.equal(kit.verifyLinear(statement,d).ok,true);
    assert.equal(d.steps.some(s => s.rule==="divide"),false);
    assert.equal(grade(answer),"right");
    assert.notEqual(grade(wrong),"right");
    assert.notEqual(grade("x=0"),"right");
    assert.notEqual(grade("x=x"),"right");
    assert.notEqual(grade(statement),"right");
    assert.notEqual(grade(outcome==="all" ? "y<0 or y>=0" : "y<0 and y>=0"),"right");
    assert.equal(grade(outcome==="all" ? "x<0 or x>=0" : "x<0 and x>=0"),"right");
    assert.equal(grade(outcome==="all" ? "all real numbers" : "no solution"),"right");
    assert.equal(grade(outcome==="all" ? "todos los números reales" : "sin solución"),"right");
    if (outcome === "all") {
      for (const ans of ["infinitely many", "infinitely many solutions", "infinite solutions", "infinitas", "infinitas soluciones", "todo número real", "todo numero real", "todos los numeros reales", "every real number"]) {
        assert.equal(grade(ans), "right", `${statement}: ${ans}`);
      }
      assert.equal(grade("ninguna"), "notYet", statement);
    } else {
      for (const ans of ["no solutions", "none", "sin solucion", "ninguna", "ninguna solución", "ninguna solucion", "{}"]) {
        assert.equal(grade(ans), "right", `${statement}: ${ans}`);
      }
      for (const ans of ["infinitely many", "infinitas"]) {
        assert.equal(grade(ans), "notYet", `${statement}: ${ans}`);
      }
    }
    assert.match(problem.solution.en.join(" "),outcome==="all"?/every real number/:/no solution/i);
    assert.match(problem.solution.es.join(" "),outcome==="all"?/todo número real/:/sin solución/i);
    const bad = structuredClone(d);
    bad.steps.at(-1).after[2]="99";
    assert.equal(kit.verifyLinear(statement,bad).ok,false);
    assert.equal(kit.linearLesson(statement,{steps:bad.steps}).ok,false);
  }
});

test("multi-step lessons refuse graphs of equations, stories, nonlinear expressions and multiple unknowns",()=>{
  for(const options of [{graph:true},{prompt:"tickets"},{prompt:"words"},{prompt:"temperature"}]){
    assert.equal(kit.linearLesson("3x+2=5x+6",options).ok,false);
  }
  for(const statement of ["x*x=x+1","x/x=2","(x-x)*x=3","(x+2)/(x-x+1)=3","2x+1=2y+3"]){
    assert.equal(kit.linearLesson(statement).ok,false,statement);
  }
  // A standard's code is no part of a lesson's math, and is refused by name. An inequality collects its terms as an
  // equation does.
  const coded=kit.linearLesson("3x+2=5x+6",{benchmark:"MA.7.AR.2.2"});
  assert.equal(coded.ok,false);
  assert.match(coded.error,/unknown field `benchmark`/);
  const ray=kit.linearLesson("2x+1<3x+5",{graph:true});
  assert.equal(ray.ok,true,JSON.stringify(ray));
  assert.equal(ray.lesson.answer,"x > -4");
  assert.deepEqual(ray.derivation.steps.map(s=>s.rule),["subtract_term","subtract","divide"]);
  assert.deepEqual(ray.lesson.key_figure.shade,[["-4","right","open"]]);
  assert.equal(kit.linearLesson("2x+1<3x+5",{prompt:"words"}).ok,false);
});

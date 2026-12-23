import test from "node:test";
import assert from "node:assert/strict";
import { wasm as kit, reportToKitResults } from "./helpers.mjs";
import Grader from "../grader.js";

test("a single DSL call isolates a variable, preserving the original relation", () => {
  for (const [problem, answer] of [["3x+2=5","x = 1"],["7/2=(-3/4)*(u-2/3)","u = -4"],["-2/3*x>=5/6","x ≤ -5/4"],["14 > 15-y","y > 1"]]) {
    const result = kit.evalDsl("isolate(" + JSON.stringify(problem) + ")");
    assert.equal(result.ok, true, result.error);
    assert.equal(result.formatted, answer);
  }
});

test("WASM returns a trace tied to the assignment, with independently replayable moves", () => {
  assert.equal(typeof kit.solveLinear, "function");
  const response = kit.solveLinear("3x+2=5");
  assert.equal(response.ok, true, response.error);
  const d = response.derivation;
  // A certificate is its math: it names no standard.
  assert.deepEqual(Object.keys(d).sort(), ["answer", "input", "outcome", "shade", "steps", "variable"]);
  assert.deepEqual(d.steps, [
    {rule:"subtract", operand:"2", after:["3x","=","3"]},
    {rule:"divide", operand:"3", after:["x","=","1"]},
  ]);
  assert.equal(kit.verifyLinear("3x+2=5", d).ok, true);
  assert.equal(kit.verifyLinear("3x-2=5", d).ok, false);
  for (const change of [
    c => c.steps[0].operand = "99",
    c => c.steps[0].after[2] = "7",
    c => c.steps.pop(),
    c => c.steps[1].operand = "0",
    c => c.steps[1].rule = "assume",
    c => c.steps[1].after = ["2x", "=", "2"],
    c => c.answer.value.right[""] = "42",
    c => c.steps[0].note = "trust me",
    c => c.family = "two_step",
  ]) {
    const bad = structuredClone(d);
    change(bad);
    assert.equal(kit.verifyLinear("3x+2=5",bad).ok, false, String(change));
  }
  // The code of a standard is no part of its math: a certificate holding one is refused.
  for (const benchmark of ["MA.7.AR.2.2", null]) {
    assert.equal(kit.verifyLinear("3x+2=5", {...d, benchmark}).ok, false);
  }
  const alternative = structuredClone(d);
  alternative.steps = [
    {rule:"divide", operand:"3", after:["x+2/3","=","5/3"]},
    {rule:"subtract", operand:"2/3", after:["x","=","1"]},
  ];
  assert.equal(kit.verifyLinear("3x+2=5",alternative).ok, true);
});

test("the witness for a decreasing operation verifies the whole ray", () => {
  assert.equal(typeof kit.solveLinear, "function");
  const original = "-2/3*x≥5/6";
  const d = kit.solveLinear(original).derivation;
  assert.deepEqual(d.shade, ["-5/4","left","closed"]);
  assert.deepEqual(d.steps.at(-1).after, ["x","<=","-5/4"]);
  for (const change of [c=>c.shade[0]="1", c=>c.shade[1]="right", c=>c.shade[2]="open", c=>c.steps[0].after[1]=">="]) {
    const bad=structuredClone(d);
    change(bad);
    assert.equal(kit.verifyLinear(original,bad).ok, false);
  }
  assert.deepEqual(kit.solveLinear("14>15-x").derivation.shade, ["1","right","open"]);
});

test("a specified subtraction is checked by both proof entry points", () => {
  const given = ["3x+2=5","Given"], final = ["x=1","Division by 3"];
  for (const reason of ["Subtraction by 99","Subtraction by 2x","Addition by 2","Subtraction by 2"]) {
    const proof = [given, ["3x=3",reason], final];
    const valid = reason === "Subtraction by 2";
    assert.equal(kit.verifyProof(proof.map(([statement,reason])=>({statement,reason}))).ok,valid,reason);
    const p = {id:"p",text:{en:"Solve 3x+2=5."},prove:"x=1",proof};
    assert.equal(kit.checkPackJson({langs:["en"],checker:"dsl",problem:[p]}).ok,valid,reason);
  }
  const unstated = {id:"p",text:{en:"Solve."},prove:"x=1",proof:[given,["3x=3","Subtraction by 2"],final]};
  const unstatedReport = kit.checkPackJson({langs:["en"],checker:"dsl",problem:[unstated]});
  assert.equal(unstatedReport.ok, false);
  assert.match(unstatedReport.results[0].doubts.join(" "), /Given premise not found/);
});

test("zero slopes, malformed input and unsupported tasks are different outcomes", () => {
  assert.equal(typeof kit.solveLinear, "function");
  for (const [text,outcome] of [["0x=0","all"],["0x=3","empty"],["x=x","all"],["x=x+1","empty"],["0x<1","all"],["0x>1","empty"]]) {
    const r=kit.solveLinear(text);
    assert.equal(r.ok,true,text);
    assert.equal(r.derivation.outcome,outcome,text);
    assert.equal(Object.hasOwn(r.derivation,"benchmark"),false);
    assert.equal(kit.verifyLinear(text,r.derivation).ok,true);
  }
  for(const [text,status] of [["x/0=3","invalid"],["1/x=2","unsupported"],["x*x=4","unsupported"],["x+y=1","unsupported"],["2x=2=3","invalid"],["1".repeat(600)+"x=5","limit"],["2 x 3=6","invalid"]]){
    const result=kit.solveLinear(text);
    assert.equal(result.ok,false,text);
    assert.equal(result.status,status,text);
    assert.equal(result.derivation,undefined);
  }
});

function packResults(problem){
  const pack={langs:["en"], checker:"dsl", problem:[{id:"p",form:"direct",...problem}]};
  const report = kit.checkPackJson(pack);
  const results=reportToKitResults(report,pack);
  return {report, result:JSON.parse(JSON.stringify(results[0]))};
}

test("isolated is a written response form, checked by the math engine and graded by the answer box", () => {
  const p={text:{en:"Solve 3x+2=5. Give x alone."},answer:"x = 1",show_as:"math",
    check:'Equation(P("3x+2"),5).solvedFor("x")',
    response:{kind:"isolated",variable:"x"}};
  const {result}=packResults(p);
  assert.equal(result.ok,true,JSON.stringify(result));
  const grade=text=>Grader.gradeTyped(p,text,{result});
  for(const text of ["x=1","1.0=x","x=2/2","x=\\frac{3}{3}"]) assert.equal(grade(text),"right",text);
  for(const text of ["3x+2=5","2x=2","x+0=1"]) assert.equal(grade(text),"isolated",text);
  for(const text of ["x=3","x=1%","x=$1","y=1","x=1/0","1","x<1","x=x+1","x=1=1"]) assert.notEqual(grade(text),"right",text);
  for(const answer of ["3x+2=5","2x=2","y=1"]){
    assert.equal(packResults({...p,answer}).result.ok,false,answer);
  }
  const {response: _,...equivalence}=p;
  assert.equal(Grader.gradeTyped(equivalence,"2x=2",{result:packResults(equivalence).result}),"right");
});

test("the Rust pack checker itself verifies the exact key ray against a solved region",()=>{
  const p={text:{en:"Solve -3x <= 12 and graph the result."}, answer:"x >= -4", show_as:"math",
    check:'solve_ineq(P("-3x"),12,"<=")', figure:{line:[-6,6]}};
  for(const [at,ray,dot,ok] of [[-4,"right","closed",true],["-8/2","right","closed",true],[-3,"right","closed",false],
    [-4,"left","closed",false],[-4,"right","open",false],["-4.0000000000000000001","right","closed",false]]){
    const {report}=packResults({...p,key_figure:{line:[-6,6],shade:[[at,ray,dot]]}});
    assert.equal(report.ok,ok,JSON.stringify([at,ray,dot,report.results[0]?.errors]));
  }
});

function lesson(statement, options={}, fields={}, settings={}) {
  const problem={id:"p",level:"practice",form:"direct",math:{operation:"isolate",statement,...options},...fields};
  const pack={langs:["en","es"],checker:"dsl",problem:[problem],...settings};
  const report=kit.checkPackJson(pack);
  return {report,r:report.results[0],problem,pack};
}

test("one assigned statement generates the key, moves, prompts and hints in both languages",()=>{
  const {r,report,problem}=lesson("3x+2=5");
  assert.equal(report.ok,true,JSON.stringify(report));
  const f=r.lesson;
  assert.equal(f.answer,"x = 1");
  assert.equal(f.check,'isolate("3x+2=5")');
  assert.deepEqual(f.response,{kind:"isolated",variable:"x"});
  assert.deepEqual(r.derivation,kit.solveLinear("3x+2=5").derivation);
  assert.deepEqual(r.worked,r.derivation.answer);
  assert.match(f.text.en,/3x\+2/);
  assert.match(f.solution.en.join(" "),/Subtract .*2.*both sides.*3x.*3.*Divide .*3.*\{\}/);
  assert.match(f.solution.es.join(" "),/Resta .*2.*ambos lados/);
  assert.equal(f.hints.en.length,3);
  const expanded={...problem,...f};
  assert.equal(lesson("3x+2=5",{},expanded).report.ok,true);
  for(const edit of [
    p=>p.text.en="Solve 3x-2=5.",p=>p.solution.es[0]="Suma 2.",p=>p.hints.en[1]="Add 2.",
    p=>p.work.en="Write x=7/3.",p=>p.response.variable="y",p=>p.answer="x=7/3",
    p=>{p.check='isolate("3x-2=5")';p.answer="x = 7/3";},
    p=>p.check='isolate("2x+4=6")',p=>p.math.statement="2x+4=6",
    p=>p.proof=[["x=1","Given"]],p=>p.part=[{text:{en:"Anything"}}],
    p=>p.given={x:1},p=>p.show_as="text",p=>p.letters={x:"positive"},
  ]){
    const bad=structuredClone(expanded);
    edit(bad);
    assert.equal(lesson("",{},bad).report.ok,false,String(edit));
  }
});

test("a generated lesson replay accepts a second route and refuses changed operations or scope",()=>{
  const steps=[{rule:"divide",operand:"3",after:["x+2/3","=","5/3"]},
    {rule:"subtract",operand:"2/3",after:["x","=","1"]}];
  const {r,report}=lesson("3x+2=5",{steps,variable:"x",domain:"real"});
  assert.equal(report.ok,true,JSON.stringify(report));
  assert.deepEqual(r.derivation.steps,steps);
  assert.match(r.lesson.solution.en.join(" "),/Divide .*3.*Subtract .*2\/3/);
  for(const options of [{steps:[]},{steps:steps.slice(1)},{steps:[{...steps[0],operand:"4"},steps[1]]},
    {domain:"integer"},{variable:"w"},{graph:true},{prompt:"unknown"},{claim:"x=6"}]){
    assert.equal(lesson("3x+2=5",options).report.ok,false,JSON.stringify(options));
  }
  // Nothing is left to teach when the unknown is alone or cancels at once.
  for(const text of ["x=1","x*x=3","x=x","0x+2=5","0x<3"]) {
    assert.equal(lesson(text).report.ok,false,text);
  }
  // A one-step equation and a two-step inequality with no graph are lessons the engine can show.
  for(const [text,answer] of [["3x=4","x = 4/3"],["3x+2<5","x < 1"]]) {
    const {report,r}=lesson(text);
    assert.equal(report.ok,true,JSON.stringify(report));
    assert.equal(r.lesson.answer,answer,text);
    assert.equal(r.lesson.key_figure,undefined,text);
  }
  for(const settings of [{langs:["fr"]},{checker:"js"},{letters:{x:"positive"}}]) {
    assert.equal(lesson("3x+2=5",{},{},settings).report.ok,false,JSON.stringify(settings));
  }
  // The citations and free-text standards a page prints are taken off before its pack reaches the engine.
  const plain=lesson("3x+2=5").r;
  assert.deepEqual(lesson("3x+2=5",{},{},{standard:[{from:"California",text:"Solve equations."}],citations:{format_version:2,groups:[]}}).r,plain);
  // What a pack cites is read by pack_file.py and never handed on: the engine names each such field, not drops it.
  for(const [options,settings] of [[{},{cite:{"us-ca.ccssm-2013":["7.EE.4.a"]}}],[{},{format_version:2}],[{},{benchmarks:["MA.7.AR.2.1"]}],
    [{},{practices:["MA.K12.MTR.1.1"]}],[{benchmark:"MA.7.AR.2.1"},{}]]) {
    const {report}=lesson("3x+2=5",options,{},settings);
    assert.equal(report.ok,false,JSON.stringify([options,settings]));
    assert.match(report.schema_errors.join(" "),new RegExp(Object.keys({...options,...settings})[0]));
  }
});

test("the ordered relation controls the verbal model, ray and reason for reversing",()=>{
  const {report,r,problem}=lesson("5/6<=-2/3*x",{prompt:"words",graph:true});
  assert.equal(report.ok,true,JSON.stringify(report));
  const f=r.lesson;
  assert.match(f.text.en,/Multiply .*x.*-2\/3.*greater than or equal to.*5\/6/);
  assert.match(f.solution.en.join(" "),/negative.*reverse/i);
  assert.match(f.solution.en.join(" "),/closed.*left/i);
  assert.deepEqual(f.key_figure.shade,[["-5/4","left","closed"]]);
  assert.deepEqual(f.figure.line,f.key_figure.line);
  const wrong=structuredClone(f);
  wrong.key_figure.shade[0][2]="open";
  assert.equal(lesson("",{},{...problem,...wrong}).report.ok,false);
  const flip=lesson("14>15-x",{prompt:"words"}).r.lesson;
  assert.match(flip.text.en,/Subtract .*x.*from .*15.*less than.*14/);
  assert.match(flip.solution.en.join(" "),/reverse/i);
});

test("ticket stories have exact plausible dollar amounts and keep the scope of the fee",()=>{
  for(const [statement,story] of [["3x+5=23",/one.*fee/i],["24=3(x+2)",/each ticket/i],["3x-2.50=15.50",/discount/i]]){
    const {r,report}=lesson(statement,{prompt:"tickets"});
    assert.equal(report.ok,true,JSON.stringify(report));
    assert.match(r.lesson.text.en,story);
    assert.match(r.lesson.solution.en.join(" "),/\$6.00/);
    assert.equal(r.lesson.answer,"x = 6");
  }
  for(const text of ["-3x+5=23","3x+5=4","3x+5=24","2/3*x+5=23","x/2+5=23","3x<=9","20-3x=2"]){
    assert.equal(lesson(text,{prompt:"tickets"}).report.ok,false,text);
  }
});

function exercise(statement,fields){
  const {pack,problem,r,report}=lesson(statement,fields);
  assert.equal(report.ok,true,JSON.stringify(report));
  Object.assign(problem,r.lesson);
  const results=reportToKitResults(kit.checkPackJson(pack),pack);
  const result=JSON.parse(JSON.stringify(results[0]));
  assert.deepEqual(result.derivation,r.derivation);
  return (answer,options={})=>Grader.gradeTyped(problem,answer,{result,...options});
}

test("the model, the meaning of the answer and its isolated form each matter",()=>{
  const grade=exercise("3x+5=23",{prompt:"tickets"});
  const valid={model:"3x+5=23",meaning:"price"};
  for(const model of ["3x+5=23","23=5+3*x","3(x)+5=23","3x+5=46/2"]){
    assert.equal(grade("6=x",{...valid,model}),"right",model);
  }
  for(const model of [undefined,"x=6","3x=18","2x+11=23","3x-5=23","3y+5=23","3x+5=23+0/y",
    "3x+5+x/x=24","3x+5=23+(x-6)/(x-6)-1","3x+5<23","3x+5=23=23","$3x+5=23"]){
    assert.equal(grade("x=6",{...valid,model}),"model",model);
  }
  assert.equal(grade("x=6",{model:valid.model}),"meaning");
  assert.equal(grade("x=6",{...valid,meaning:"tickets"}),"meaning");
  assert.equal(grade("3x+5=23",valid),"isolated");
  assert.equal(grade("x=6",{...valid,result:{ok:false}}),"notYet");
  assert.equal(grade("x=6",{...valid,result:{ok:true}}),"notYet");
  const grouped=exercise("24=3(t+2)",{prompt:"tickets"});
  assert.equal(grouped("t=6",{model:"3t+6=24",meaning:"price"}),"right");
  assert.equal(grouped("t=6",{model:"3t+2=24",meaning:"price"}),"model");
});

test("student inequality requires the assigned model and the complete ray",()=>{
  const grade=exercise("5/6<=-2/3*x",{prompt:"words",graph:true});
  const valid={model:"-2/3*x>=5/6",shade:["-5/4","left","closed"]};
  assert.equal(grade("x <= -1.25",valid),"right");
  assert.equal(grade("-5/4>=x",{model:"5/6 ≤ (-2/3)x",shade:["-10/8","left","closed"]}),"right");
  assert.equal(grade("x ≤ -5/4",{...valid,model:"-2/3*x<=5/6"}),"model");
  for(const shade of [undefined,["-1.25","right","closed"],["-1.25","left","open"],["-1","left","closed"],
    ["-1.2500000000000000001","left","closed"],["-125%","left","closed"],["-5/0","left","closed"]]){
    assert.equal(grade("x <= -1.25",{...valid,shade}),"graph",JSON.stringify(shade));
  }
  assert.equal(grade("x >= -1.25",valid),"notYet");
  assert.equal(grade("x < -1.25",valid),"notYet");
});

test("identity operations are omitted from auto routes, but grouping still requires writing the model",()=>{
  // 1*x<4 leaves no step to teach once identity operations are skipped.
  const idOnly = lesson("1*x<4", {prompt:"words"});
  assert.equal(idOnly.report.ok, false);
  assert.match(idOnly.report.results[0].errors.join(" "), /no step to teach/i);
  // 3(x+0)=9 emits [divide 3] without subtracting 0, still requires its model, and rejects empty steps.
  const grade=exercise("3(x+0)=9",{prompt:"words"});
  assert.equal(grade("x=3",{model:"x=3"}),"model");
  assert.equal(grade("x=3",{model:"3(x+0)=9"}),"right");
  const statement="3(x+0)=9", d=kit.solveLinear(statement).derivation;
  assert.deepEqual(d.steps.map(s => [s.rule, s.operand]), [["divide", "3"]]);
  assert.equal(kit.verifyLinear(statement, d).ok, true);
  assert.equal(kit.verifyLinear(statement,{...d,steps:[]}).ok,false);
});

test("teaching verification pairs: progress, loops, circular proofs, and checked substitution (WASM)",()=>{
  // 1. Identity op refused vs dividing/multiplying by -1 accepted.
  assert.equal(kit.linearLesson("3x+2=5", {steps:[
    {rule:"add",operand:"0",after:["3x+2","=","5"]},
    {rule:"subtract",operand:"2",after:["3x","=","3"]},
    {rule:"divide",operand:"3",after:["x","=","1"]},
  ]}).ok, false);
  assert.equal(kit.linearLesson("-x=3", {steps:[{rule:"divide",operand:"-1",after:["x","=","-3"]}]}).ok, true);
  assert.equal(kit.linearLesson("-x<3", {steps:[{rule:"multiply",operand:"-1",after:["x",">","-3"]}]}).ok, true);

  // 2. Restated rewrite refused vs distribute-then-combine accepted (linear, pack proof, verifyProof).
  assert.equal(kit.linearLesson("2(x+3)+x=12", {steps:[
    {rule:"simplify",operand:null,after:["3x+6","=","12"]},
    {rule:"simplify",operand:null,after:["3x+6","=","12"]},
    {rule:"subtract",operand:"6",after:["3x","=","6"]},
    {rule:"divide",operand:"3",after:["x","=","2"]},
  ]}).ok, false);
  assert.equal(kit.linearLesson("2(x+3)+x=12", {steps:[
    {rule:"simplify",operand:null,after:["2x+6+x","=","12"]},
    {rule:"simplify",operand:null,after:["3x+6","=","12"]},
    {rule:"subtract",operand:"6",after:["3x","=","6"]},
    {rule:"divide",operand:"3",after:["x","=","2"]},
  ]}).ok, true);
  const badProofRewrite = [
    ["2(x + 3) + x = 12", "Given"],
    ["3x + 6 = 12", "Simplify"],
    ["3x + 6 = 12", "Combine like terms"],
    ["3x = 6", "Subtraction by 6"],
    ["x = 2", "Division by 3"],
  ];
  const goodProofRewrite = [
    ["2(x + 3) + x = 12", "Given"],
    ["2x + 6 + x = 12", "Distributive Property"],
    ["3x + 6 = 12", "Combine like terms"],
    ["3x = 6", "Subtraction by 6"],
    ["x = 2", "Division by 3"],
  ];
  assert.equal(kit.verifyProof(badProofRewrite.map(([statement, reason]) => ({statement, reason}))).ok, false);
  assert.equal(kit.verifyProof(goodProofRewrite.map(([statement, reason]) => ({statement, reason}))).ok, true);
  assert.equal(packResults({text:{en:"Prove."},prove:"x = 2",proof:badProofRewrite}).result.ok, false);
  assert.equal(packResults({text:{en:"Prove."},prove:"x = 2",proof:goodProofRewrite}).result.ok, true);

  // 3. Round-trip loop refused vs zero form accepted.
  assert.equal(kit.linearLesson("3x+2=5", {steps:[
    {rule:"add",operand:"7",after:["3x+9","=","12"]},
    {rule:"subtract",operand:"7",after:["3x+2","=","5"]},
    {rule:"subtract",operand:"2",after:["3x","=","3"]},
    {rule:"divide",operand:"3",after:["x","=","1"]},
  ]}).ok, false);
  assert.equal(kit.linearLesson("3x+2=5", {steps:[
    {rule:"subtract",operand:"5",after:["3x-3","=","0"]},
    {rule:"add",operand:"3",after:["3x","=","3"]},
    {rule:"divide",operand:"3",after:["x","=","1"]},
  ]}).ok, true);

  // 4. Double flip refused vs swap-divide-swap accepted.
  assert.equal(kit.linearLesson("-2x<6", {steps:[
    {rule:"multiply",operand:"-1",after:["2x",">","-6"]},
    {rule:"multiply",operand:"-1",after:["-2x","<","6"]},
    {rule:"divide",operand:"-2",after:["x",">","-3"]},
  ]}).ok, false);
  assert.equal(kit.linearLesson("6>-2x", {steps:[
    {rule:"swap",operand:null,after:["-2x","<","6"]},
    {rule:"divide",operand:"-2",after:["x",">","-3"]},
  ]}).ok, true);

  // 5. Extra work after isolation refused vs right-isolation swap accepted.
  assert.equal(kit.linearLesson("3x+2=5", {steps:[
    {rule:"subtract",operand:"2",after:["3x","=","3"]},
    {rule:"divide",operand:"3",after:["x","=","1"]},
    {rule:"multiply",operand:"2",after:["2x","=","2"]},
    {rule:"divide",operand:"2",after:["x","=","1"]},
  ]}).ok, false);
  assert.equal(kit.linearLesson("5=3x+2", {steps:[
    {rule:"subtract",operand:"2",after:["3","=","3x"]},
    {rule:"divide",operand:"3",after:["1","=","x"]},
    {rule:"swap",operand:null,after:["x","=","1"]},
  ]}).ok, true);

  // 6. Auto routes contain no identity steps; already-isolated inputs are refused with "no step to teach".
  for (const s of ["2x+0=6", "0+3x=6", "1x+2=5", "2(x+0)=6"]) {
    const r = kit.linearLesson(s);
    assert.equal(r.ok, true, s);
    for (const st of r.derivation.steps) {
      if (st.rule === "add" || st.rule === "subtract") assert.notEqual(st.operand, "0", s);
      if (st.rule === "multiply" || st.rule === "divide") assert.notEqual(st.operand, "1", s);
    }
  }
  for (const s of ["x+0=5", "1x=5", "1/1x=4", "x/1=5", "x-0>1", "1*x<4", "(x)=3"]) {
    const r = kit.linearLesson(s);
    assert.equal(r.ok, false, s);
    assert.match(r.error, /no step to teach/i, s);
  }
  assert.deepEqual(kit.linearLesson("-x=3").derivation.steps.map(s => [s.rule, s.operand]), [["divide", "-1"]]);

  // 7. Pack proof rejects goal-as-Given while goal-free verifyProof and backward proofs stay valid.
  assert.equal(packResults({text:{en:"Prove."},prove:"x = 4",proof:[["x = 4","Given"]]}).result.ok, false);
  assert.equal(packResults({text:{en:"Prove."},prove:"x = 4",proof:[["2x + 3 = 11","Given"],["x = 4","Given"]]}).result.ok, false);
  assert.equal(packResults({text:{en:"Prove."},prove:"x = 4",proof:[["x = 8/2","Given"]]}).result.ok, false);
  assert.equal(packResults({text:{en:"Prove."},prove:"x = 4",proof:[["2x + 3 = 11","Given"],["2x = 8","Subtraction by 3"],["x = 4","Division by 2"]]}).result.ok, true);
  assert.equal(packResults({text:{en:"Prove."},prove:"2x + 3 = 11",proof:[["x = 4","Given"],["2x = 8","Multiplication by 2"],["2x + 3 = 11","Addition by 3"]]}).result.ok, true);
  assert.equal(packResults({text:{en:"Prove."},prove:"CD = AB",proof:[["AB = CD","Given"],["CD = AB","Symmetric Property of Equality"]]}).result.ok, true);
  assert.equal(packResults({text:{en:"Prove."},prove:"3x + 6 = 12",proof:[["2(x + 3) + x = 12","Given"],["2x + 6 + x = 12","Distributive Property"],["3x + 6 = 12","Combine like terms"]]}).result.ok, true);
  assert.equal(packResults({text:{en:"Prove."},prove:"x = 4",proof:[["(x) = (4)","Given"],["x = 4","Simplify"]]}).result.ok, false);
  assert.equal(packResults({text:{en:"Prove."},prove:"x = 4",proof:[["1x = 4","Given"],["x = 4","Simplify"]]}).result.ok, false);
  assert.equal(packResults({text:{en:"Prove."},prove:"CD = AB",proof:[["AB = CD","Given"],["CD = AB","Algebra"]]}).result.ok, false);
  assert.equal(kit.verifyProof([{statement:"x = 4",reason:"Given"}]).ok, true);

  // 8. Bilingual substitution prints checked bound (4x=2 -> 1/2, 2x=5 -> 5/2) even when step writes 2/4 or 2.5.
  for (const [stmt, step, expected] of [
    ["4x=2", {rule:"divide",operand:"4",after:["x","=","2/4"]}, "4(1/2) = 2"],
    ["2x=5", {rule:"divide",operand:"2",after:["x","=","2.5"]}, "2(5/2) = 5"],
  ]) {
    for (const lang of ["en", "es"]) {
      const r = kit.linearLesson(stmt, {lang, steps:[step]});
      assert.equal(r.ok, true, `${stmt} ${lang}: ${r.error}`);
      assert.ok(r.lesson.solution[lang][0].includes(expected), `${stmt} ${lang}: ${r.lesson.solution[lang][0]}`);
    }
  }
});

test("ordinary fractional coefficients work on either side without losing grouping",()=>{
  // Each undoes its operations on the unknown in turn, except where three of them are collected first.
  for (const [text,answer,rules] of [
    ["-x/5>3","x < -15",["divide"]],["-3x/4<=-5/6","x ≥ 10/9",["divide"]],
    ["3x/4+2=5","x = 4",["subtract","divide"]],["5=2(x+1)/3","x = 13/2",["swap","divide","subtract"]],
    ["4>=-(y/2)","y ≥ -8",["swap","divide"]],["2=(3X-1)/4","X = 3",["simplify","subtract_term","subtract","divide"]],
  ]){
    const r=kit.solveLinear(text);
    assert.equal(r.formatted,answer,text);
    assert.deepEqual(r.derivation.steps.map(s=>s.rule),rules,text);
    assert.equal(kit.verifyLinear(text,r.derivation).ok,true);
    const response=lesson(text,{prompt:"words"});
    // A story is told of operations undone in turn, never of terms collected.
    assert.equal(response.report.ok,!rules.includes("simplify"),JSON.stringify(response.report));
  }
  assert.equal(kit.solveLinear("3x/0+2=5").status,"invalid");
  assert.equal(kit.solveLinear("5/(2x)=3").status,"unsupported");
});

test("an isolated legacy proof goal requires reaching that form",()=>{
  for(const [rows,ok] of [
    [[["3x+2=5","Given"]],false],
    [[["3x+2=5","Given"],["3x=3","Subtraction by 2"]],false],
    [[["3x+2=5","Given"],["3x=3","Subtraction by 2"],["x=1","Division by 3"]],true],
    [[["3x+2=5","Given"],["3x=3","Subtraction by 2"],["x=1","Division by 3"],["1=x","Symmetric"]],true],
  ]){
    const p={text:{en:"Solve."},proof:rows,prove:"x=1"};
    assert.equal(packResults(p).result.ok,ok,JSON.stringify(rows));
  }
});

test("signed elapsed times give a second real context for rational rates",()=>{
  const {r,report}=lesson("3=(-3/2)*t+6",{prompt:"temperature"});
  assert.equal(report.ok,true,JSON.stringify(report));
  assert.match(r.lesson.text.en,/noon.*6.*3\/2.*before noon.*3/);
  assert.match(r.lesson.text.es,/antes del mediodía/);
  assert.match(r.lesson.solution.en.join(" "),/2.*°C per hour/);
  assert.equal(r.lesson.answer,"t = 2");
  const grade=exercise("3=(-3/2)*t+6",{prompt:"temperature"});
  const fields={model:"6-1.5t=3",meaning:"rate"};
  assert.equal(grade("t=2",fields),"right");
  assert.equal(grade("t=2",{...fields,meaning:"hours"}),"meaning");
  assert.equal(grade("t=2",{meaning:"rate",model:"6+1.5t=3"}),"model");
  const grouped=lesson("3/2*(u-1/2)=-3",{prompt:"temperature"});
  assert.equal(grouped.report.ok,true,JSON.stringify(grouped.report));
  assert.match(grouped.r.lesson.text.en,/1\/2.*lower.*3\/2.*after noon/);
  assert.equal(grouped.r.lesson.answer,"u = -3/2");
  for (const statement of ["3x>4","6-3x=4","3(x+0)=9"]) {
    assert.equal(lesson(statement,{prompt:"temperature"}).report.ok,false,statement);
  }
});

import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const cli = (args, input) => spawnSync(process.execPath, [
  fileURLToPath(new URL("../../src/math_engine.mjs", import.meta.url)), ...args,
], {encoding:"utf8", input});

test("a lesson request keeps the caller's assignment and checked work together",()=>{
  const statement="3x+2=5";
  const result=kit.linearLesson(statement);
  assert.equal(result.ok,true,JSON.stringify(result));
  assert.equal(result.lesson.answer,"x = 1");
  assert.deepEqual(result.derivation,kit.solveLinear(statement).derivation);
  const steps=[{rule:"divide",operand:"3",after:["x+2/3","=","5/3"]},
    {rule:"subtract",operand:"2/3",after:["x","=","1"]}];
  const spanish=kit.linearLesson(statement,{lang:"es",steps});
  assert.equal(spanish.ok,true);
  assert.match(spanish.lesson.solution.es[0],/Divide/);
  for (const options of [{statement:"3x-2=5"}, {operation:"solve"}, {lang:"xx"}, {lang:null},
    {steps:[]},{steps:[{...steps[0], operand:"9"},steps[1]]}, [], null, "x"]) {
    assert.equal(kit.linearLesson(statement,options).ok,false,JSON.stringify(options));
  }
  // A two-step inequality is worked out with or without its graph.
  const plain=kit.linearLesson("3x+2>5"), drawn=kit.linearLesson("3x+2>5",{graph:true});
  assert.equal(plain.ok && drawn.ok,true);
  assert.deepEqual(plain.derivation,drawn.derivation);
  assert.equal(plain.lesson.key_figure,undefined);
  assert.deepEqual(drawn.lesson.key_figure.shade,[["1","right","open"]]);
});

test("teach prints a readable solution in either language and fails without inventing a lesson",()=>{
  const example=cli(["teach","3x+2=5"]);
  assert.equal(example.status,0,example.stderr);
  assert.match(example.stdout,/Solve 3x\+2 = 5.*\n.*Subtract 2 from both sides\..*3x = 3.*\n.*Divide both sides by 3\..*x = 1\. Check by substitution 3\(1\)\+2 = 5/);
  for (const lang of ["es","en"]) {
    const result=cli(["teach","-2/3*x>=5/6",JSON.stringify({lang,prompt:"words",graph:true})]);
    assert.equal(result.status,0,result.stderr);
    assert.match(result.stdout,/x ≤ -5\/4/);
    assert.match(result.stdout,lang==="es" ? /invierte.*izquierda/ : /reverse.*left/);
    assert.doesNotMatch(result.stdout,/\\|\{\}/);
  }
  const one=cli(["teach","3x=2"]);
  assert.equal(one.status,0,one.stderr);
  assert.match(one.stdout,/Divide both sides by 3\..*x = 2\/3/);
  for (const args of [["x=2"],["3x+2=5","{"],["3x+2=5",'{"statement":"2x+1=7"}']]) {
    const r=cli(["teach",...args]);
    assert.equal(r.status,1);
    assert.equal(r.stdout,"");
    assert.doesNotMatch(r.stderr,/at runCli/);
  }
});

test("verify-linear accepts a full solver response or certificate against the original statement",()=>{
  const raw=cli(["linear","3x+2=5"]).stdout, r=JSON.parse(raw);
  for(const input of [raw,JSON.stringify(r.derivation)]) {
    const res=cli(["verify-linear","3x+2=5"],input);
    assert.equal(res.status,0,res.stderr);
    assert.equal(JSON.parse(res.stdout).formatted,"x = 1");
  }
  for(const [assignment,input] of [["3x-2=5",raw],["3x+2=5",raw.replace('"operand": "2"','"operand": "9"')],
    ["3x+2=5","null"],["3x+2=5",""],["3x+2=5",JSON.stringify({...r,formatted:"x = 2"})]]){
    const res=cli(["verify-linear",assignment],input);
    assert.equal(res.status,1);
    assert.equal(JSON.parse(res.stdout).ok,false);
  }
});

test("a certificate is its math alone, and one with the code of a standard in it is refused",()=>{
  const linear=JSON.parse(cli(["linear","3x+2=5"]).stdout), roots=JSON.parse(cli(["roots","x^2=12"]).stdout);
  for(const [command,statement,fresh] of [["verify-linear","3x+2=5",linear],["verify-roots","x^2=12",roots]]){
    for(const input of [fresh.derivation,fresh]){
      const res=cli([command,statement],JSON.stringify(input));
      assert.equal(res.status,0,command+res.stdout);
      assert.deepEqual(JSON.parse(res.stdout),fresh);
    }
    for(const code of ["MA.7.AR.2.2",null]){
      const old={...fresh.derivation,benchmark:code};
      for(const input of [old,{...fresh,derivation:old}]){
        assert.equal(cli([command,statement],JSON.stringify(input)).status,1,command+code);
      }
    }
    const changed={...fresh.derivation,variable:"y",benchmark:"MA.7.AR.2.2"};
    assert.equal(cli([command,statement],JSON.stringify(changed)).status,1,command);
  }
});

test("explanations state the equality and order properties behind a move",()=>{
  const example=kit.linearLesson("3x+2=5").lesson;
  assert.match(example.solution.en[0],/same.*equal/i);
  assert.match(example.solution.en[1],/nonzero/i);
  assert.match(kit.linearLesson("3x+2=5",{lang:"es"}).lesson.solution.es[1],/distinto de cero/i);
  assert.match(kit.linearLesson("3x<6").lesson.solution.en[0],/positive.*order/i);
  assert.match(kit.linearLesson("y-4>3").lesson.solution.en[0],/same.*order/i);
  assert.match(kit.linearLesson("x\/(-2)<3").lesson.solution.en[0],/negative.*reverse/i);
});

test("the browser and CLI use the same standalone WASM interface and lesson text",async()=>{
  const {readFileSync} = await import("node:fs");
  const {instantiateMathEngine, lessonText} = await import("../../src/math_engine_wasm.mjs");
  const browser = await instantiateMathEngine(readFileSync(new URL("../wasm/math_engine.wasm",import.meta.url)));
  for (const statement of ["3x+2=5","5/6<=-2/3*x"]) {
    const options={lang:"es",prompt:"words",graph:statement.includes("<")};
    const expected=kit.linearLesson(statement,options);
    assert.deepEqual(browser.linearLesson(statement,options),expected);
    const text=lessonText(expected.lesson, "es");
    assert.equal([text.prompt,...text.steps].join("\n"),cli(["teach",statement,JSON.stringify(options)]).stdout.trim());
    assert.equal(text.hints.length,3);
    assert.doesNotMatch(text.hints.join(" "),/\\/);
  }
});

test("letter choice and classroom notation survive the complete student grading path",()=>{
  const forms = ["3x+2=5","1.5x-1=2","(-1/5)x≤3","1/3*x<2","4(x-3)=2","-x/4>1","x÷(-2)≥5",
    "2·x−1=3","-.5x+1=2","20 - 3x = 14","3×x+2 = 5","x / (-1/2) >= 3","2(x+1)/3=4",
    "1/2x+1=3/2","-x>4","-x+2=5","0.000001*x+0.33333333333333333=0.000002",
    "6=x/2+3","(-2/3)*x+(-5/6)=-1/4","x--1>7","3x/4+2=5","3x+2=0.0",
    "03x+02=05","x(3)+2=5","x (1/004) >= 03","02.050x+0.0001=04.2"];
  for(const variable of "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"){
    for(const form of forms){
      const statement=form.replaceAll("x",variable);
      const options={variable,prompt:"words",graph:/[<>≤≥]/.test(statement)};
      const {report,r,pack,problem}=lesson(statement,options);
      assert.equal(report.ok,true,statement);
      Object.assign(problem,r.lesson);
      const result=JSON.parse(JSON.stringify(reportToKitResults(kit.checkPackJson(pack),pack)[0]));
      const args={result,model:statement,shade:r.derivation.shade};
      assert.equal(Grader.gradeTyped(problem,problem.answer,args),"right",statement);
      assert.notEqual(Grader.gradeTyped(problem,statement,args),"right",statement);
    }
  }
});

test("the pack report identifies the reader that produced each exact linear lesson", () => {
  for (const [canonical, general, letter, op, rhs, shade] of [
    ["5/6<=-2/3x", "5/6<=-2/3*x", "x", "≤", "-5/4", ["-5/4","left","closed"]],
    ["14>15-x", "14>15-y", "y", ">", "1", ["1","right","open"]],
    ["3=-3/2x+6", "3=(-3/2)*t+6", "t", "=", "2", null],
    ["1/2>=-2/3(x-1)", "1/2>=-2/3*(x-1)", "x", "≥", "1/4", ["1/4","right","closed"]],
  ]) {
    for (const [statement, reader, variable] of [[canonical, "canonical", "x"], [general, "general", letter]]) {
      const {report, result} = packResults({
        level: "practice", math: {operation: "isolate", statement, graph: op !== "="},
      });
      assert.equal(report.ok, true, JSON.stringify(report.errors));
      assert.equal(report.results[0].linear_reader, reader, statement);
      assert.equal(result.linear_reader, reader, statement);
      const d = result.derivation;
      assert.deepEqual(d.answer.value, {left: {[variable]: "1"}, op, right: {"": rhs}});
      assert.deepEqual(d.shade, shade);
      assert.equal(d.variable, variable);
      assert.equal(Object.hasOwn(d, "benchmark"), false);
      assert.equal(kit.verifyLinear(statement, d).ok, true, statement);
    }
  }
});

test("generated linear lessons follow pack decimal marks in Spanish worksheet and key", async () => {
  const { createRequire } = await import("node:module");
  const require = createRequire(import.meta.url);
  const P = require("../pages.js");
  const { lessonText } = await import("../../src/math_engine_wasm.mjs");
  const base = {
    checker: "dsl", langs: ["en", "es"], default_lang: "en", grade: 7,
    title: { en: "Linear", es: "Lineal" }, focus: { en: "Solve", es: "Resolver" },
    example: {
      text: { en: "Solve \\(0.5x = 1\\).", es: "Resuelve \\(0,5x = 1\\)." },
      steps: { en: ["Divide by 0.5.", "x = 2."], es: ["Divide entre 0,5.", "x = 2."] },
      answer: "2", check: "1 / 0.5",
    },
    problem: [{ id: "p1", level: "practice", form: "direct", math: { operation: "isolate", statement: "0.5x + 1.5 = 4" } }],
  };
  const localized = { ...base, numbers: { es: { decimal: "," } } };
  const rep = kit.checkPackJson(localized);
  assert.equal(rep.ok, true, JSON.stringify(rep));
  const p1 = rep.results.find((r) => r.id === "p1");
  assert.ok(p1.lesson.text.en.includes("0.5x + 1.5 = 4"));
  assert.ok(p1.lesson.text.es.includes("0{,}5x + 1{,}5 = 4"), p1.lesson.text.es);
  assert.ok(p1.lesson.solution.es.some((s) => s.includes("0{,}5(5) + 1{,}5 = 4")), JSON.stringify(p1.lesson.solution.es));
  assert.ok(lessonText(p1.lesson, "es").prompt.includes("0,5x + 1,5 = 4"));
  const filled = structuredClone(localized);
  Object.assign(filled.problem[0], p1.lesson);
  const ws = P.worksheet(filled, "both");
  const key = P.answerKey(filled, "both");
  assert.ok(ws.includes("0.5x + 1.5 = 4") && ws.includes("0{,}5x + 1{,}5 = 4"));
  assert.ok(key.includes("0.5(5) + 1.5 = 4") && key.includes("0{,}5(5) + 1{,}5 = 4"));

  // Positive control: without [numbers.es], Spanish keeps the kit's decimal point.
  const plainRep = kit.checkPackJson(base);
  const plainP1 = plainRep.results.find((r) => r.id === "p1");
  assert.ok(plainP1.lesson.text.es.includes("0.5x + 1.5 = 4"));
  assert.ok(!plainP1.lesson.text.es.includes("0{,}5"));

  // Helper option forwarding: linearLesson passes optional numbers.
  const direct = kit.linearLesson("0.5x + 1.5 = 4", { lang: "es", numbers: { es: { decimal: "," } } });
  assert.equal(direct.ok, true, JSON.stringify(direct));
  assert.ok(direct.lesson.text.es.includes("0{,}5x + 1{,}5 = 4"));
});

test("Unicode minus (U+2212) works across statements, proposed steps, operands, reversals, and EN/ES explanations", () => {
  // 1. Original statements (equations & inequalities) with U+2212
  for (const [statement, answer, shade] of [
    ["3x−2=5", "x = 7/3", null],
    ["−2x+4=10", "x = -3", null],
    ["−2/3*x≥5/6", "x ≤ -5/4", ["-5/4", "left", "closed"]],
    ["14>15−x", "x > 1", ["1", "right", "open"]],
  ]) {
    const r = kit.solveLinear(statement);
    assert.equal(r.ok, true, `${statement}: ${r.error}`);
    assert.equal(r.formatted, answer, statement);
    assert.deepEqual(r.derivation.shade, shade, statement);
    assert.equal(kit.verifyLinear(statement, r.derivation).ok, true, statement);
  }

  // 2. Proposed steps with U+2212 in operands and middle/final lines (incl. exact fractions)
  for (const [statement, steps, expectedAnswer] of [
    [
      "3x+2=5",
      [
        { rule: "add", operand: "−2", after: ["3x", "=", "3"] },
        { rule: "divide", operand: "3", after: ["x", "=", "1"] },
      ],
      "x = 1",
    ],
    [
      "4x−3=−6",
      [
        { rule: "add", operand: "3", after: ["4x", "=", "−3"] },
        { rule: "divide", operand: "4", after: ["x", "=", "−3/4"] },
      ],
      "x = -3/4",
    ],
    [
      "−2x<6",
      [{ rule: "divide", operand: "−2", after: ["x", ">", "−3"] }],
      "x > -3",
    ],
    [
      "−3/5*x≤9/10",
      [{ rule: "divide", operand: "−3/5", after: ["x", "≥", "−3/2"] }],
      "x ≥ -3/2",
    ],
    [
      "3x+2=5",
      [
        { rule: "divide", operand: "3", after: ["x+2/3", "=", "5/3"] },
        { rule: "add", operand: "−2/3", after: ["x", "=", "1"] },
      ],
      "x = 1",
    ],
  ]) {
    const r = kit.linearLesson(statement, { lang: "en", steps });
    assert.equal(r.ok, true, `${statement}: ${r.error}`);
    assert.equal(r.lesson.answer, expectedAnswer, statement);
    for (const s of r.derivation.steps) {
      assert.equal(s.operand?.includes("−") ?? false, false, `${statement}: ${s.operand}`);
      assert.equal(s.after.some((p) => p.includes("−")), false, `${statement}: ${JSON.stringify(s.after)}`);
    }
  }

  // 3. Bilingual EN/ES reversal explanation emitted for negative U+2212 operand
  for (const [statement, steps] of [
    ["−2x<6", [{ rule: "divide", operand: "−2", after: ["x", ">", "−3"] }]],
    ["−x/2≥3/5", [{ rule: "multiply", operand: "−2", after: ["x", "≤", "−6/5"] }]],
  ]) {
    for (const [lang, pattern] of [
      ["en", /factor is negative.*reverse/i],
      ["es", /factor es negativo.*invierte/i],
    ]) {
      const r = kit.linearLesson(statement, { lang, steps });
      assert.equal(r.ok, true, `${statement} ${lang}: ${r.error}`);
      assert.match(r.lesson.solution[lang].join(" "), pattern, `${statement} ${lang}`);
    }
  }

  // 4. Wrong-step and no-op rejections still hold with U+2212
  for (const [statement, steps] of [
    ["−2x<6", [{ rule: "divide", operand: "−2", after: ["x", "<", "−3"] }]],
    ["−x/2<3", [{ rule: "multiply", operand: "−2", after: ["x", "<", "−6"] }]],
    [
      "3x+2=−4",
      [
        { rule: "subtract", operand: "2", after: ["3x", "=", "−2"] },
        { rule: "divide", operand: "3", after: ["x", "=", "−2/3"] },
      ],
    ],
    [
      "3x-2=5x-6",
      [
        { rule: "simplify", operand: null, after: ["3x−2", "=", "5x−6"] },
        { rule: "subtract_term", operand: "3", after: ["−2", "=", "2x−6"] },
        { rule: "swap", operand: null, after: ["2x−6", "=", "−2"] },
        { rule: "add", operand: "6", after: ["2x", "=", "4"] },
        { rule: "divide", operand: "2", after: ["x", "=", "2"] },
      ],
    ],
  ]) {
    assert.equal(kit.linearLesson(statement, { steps }).ok, false, statement);
  }
});

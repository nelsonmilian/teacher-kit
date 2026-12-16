// Run the production lesson path, including the same JSON conversion used
// when building a student page. Inputs contain no executable checks.
import {readFileSync} from "node:fs";
import {isDeepStrictEqual as same} from "node:util";
import {loadKitWasm, reportToKitResults} from "../../src/kit_check.mjs";
import Core from "../../web/core.js";

const kit = await loadKitWasm();

function trial({original, correct, wrong, alternate, expected, shade, prompt, model, variable, code, compact=false}) {
  const statement = original.join(compact ? "" : " ");
  const math = {operation:"isolate", statement, graph:!!shade, prompt, benchmark:code, variable, domain:"real"};
  const problem = {id:"test", form:"direct", level:"practice", math};
  const pack = {checker:"dsl", langs:["en","es"], benchmarks:[code], problem:[problem]};
  const author = kit.checkPackJson(pack);
  if (!author.ok) return {tests:{author:false}, errors:author};
  const {derivation:d, lesson:f} = author.results[0];
  const full = {...pack, problem:[{...problem,...f}]};
  const checked = kit.checkPackJson(full);
  const row = JSON.parse(JSON.stringify(reportToKitResults(checked,full)))[0];
  const tests = {
    author:author.ok, expanded:checked.ok, origin:same(d.input,original), scope:d.benchmark===code,
    replay:kit.verifyLinear(statement,d).ok, exact:same(d.answer,expected) && same(row.worked,expected),
    trace:same(row.derivation,d), ray:same(d.shade,shade), drawing:!Core.drawnChecks(full,[row]).length,
    lesson:["en","es"].every(l=>f.hints[l].length===3 && f.solution[l].at(-1).includes("{}") && f.text[l] && f.work[l]),
    graphKey:shade ? same(f.key_figure.shade,[shade]) : !f.key_figure,
    changedKey:!kit.checkPackJson({...pack, problem:[{...problem,answer:wrong}]}).ok,
    changedPrompt:!kit.checkPackJson({...pack,problem:[{...problem,text:{...f.text,en:f.text.en+" + 1"}}]}).ok,
    changedInput:!kit.verifyLinear(statement+"+1",d).ok,
    changedMove:!kit.verifyLinear(statement,{...d,steps:d.steps.map((s,i)=>i===d.steps.length-1 ? {...s,operand:"1234567"} : s)}).ok,
    unfinished:!kit.verifyLinear(statement,{...d,steps:[]}).ok,
    // An identity operation may leave an already isolated penultimate
    // line. Truncation is then a valid shorter solution.
    truncated:kit.verifyLinear(statement,{...d,steps:d.steps.slice(0,-1)}).ok ===
      (d.steps.length>1 && same(d.steps.at(-2).after,d.steps.at(-1).after)),
  };
  function grade(answer, extras={}) {
    return Core.gradeTyped(full.problem[0], answer, {result:row,model,shade,meaning:prompt==="temperature"?"rate":"price",...extras});
  }
  tests.key = grade(correct)==="right";
  tests.alternate = grade(alternate)==="right";
  tests.wrong = grade(wrong)!=="right";
  tests.copied = grade(statement)!=="right";
  if (expected.kind==="region") {
    const all = expected.value.pieces.length!==0;
    tests.words = grade(all ? "all real numbers" : "no solution")==="right";
    tests.wrongVariable = grade(all ? "y<0 or y>=0" : "y<0 and y>=0")!=="right";
    tests.point = grade(variable+" = 0")!=="right";
  }
  if (prompt!=="symbols") {
    tests.noModel = grade(correct,{model:""})==="model";
    tests.wrongModel = grade(correct,{model:model+" + 1"})==="model";
    tests.solvedModel = grade(correct,{model:correct})==="model";
  }
  if (prompt==="tickets" || prompt==="temperature") tests.unit = grade(correct,{meaning:"tickets"})==="meaning";
  if (shade) {
    const [n,dir,edge] = shade;
    tests.noGraph = grade(correct,{shade:null})==="graph";
    tests.flippedOrder = grade(correct.replace(/[<>]/, s => s==="<"?">":"<"))!=="right";
    for(const [kind,bad] of [["endpoint",["1234567",dir,edge]],["side",[n,dir==="left"?"right":"left",edge]],
        ["dot",[n,dir,edge==="closed"?"open":"closed"]]]){
      tests[kind] = grade(correct,{shade:bad})==="graph";
      tests[kind+"Key"] = !kit.checkPackJson({...pack,problem:[{...problem,
        key_figure:{...f.key_figure,shade:[bad]}}]}).ok;
    }
  }
  return {tests, derivation:d, prompt:f.text, solution:f.solution};
}
function edge({original,expected}) {
  const assignment = original.join(" ");
  const result = kit.solveLinear(assignment);
  const tests = {outside:!kit.linearLesson(assignment).ok};
  if (expected === "invalid") {
    tests.invalid = !result.ok && result.status === "invalid" && !result.derivation;
    return {tests};
  }
  const d = result.derivation;
  if (!result.ok) return {tests:{...tests,computed:false}};
  tests.outcome = d.outcome === expected && !d.benchmark && d.shade === null && d.steps.length === 0;
  tests.origin = same(d.input, original) && d.variable === "x";
  tests.replay = kit.verifyLinear(assignment, d).ok;
  tests.flip = !kit.verifyLinear(assignment, {...d,outcome:expected === "all" ? "empty" : "all"}).ok;
  tests.point = !kit.verifyLinear(assignment, {...d,answer:{kind:"rational",value:"1"}}).ok;
  return {tests,derivation:d};
}

const requests = JSON.parse(readFileSync(0,"utf8"));
process.stdout.write(JSON.stringify(requests.map(process.argv[2] === "--edges" ? edge : trial)));

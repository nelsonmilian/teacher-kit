// Compare the checked worksheet and student grader with the separate polynomial solver.
import {pathToFileURL} from "node:url";
import assert from "node:assert/strict";
import {loadKitWasm, reportToKitResults} from "../../src/kit_check.mjs";
import Core from "../../web/core.js";

export const kit = await loadKitWasm();
const benchmark = "MA.8.AR.2.3";

export function exercise(statement) {
  const math = {operation:"power_roots", statement, benchmark, domain:"real"};
  const problem = {id:"roots", level:"practice", form:"direct", math};
  const pack = {checker:"dsl", langs:["en","es"], benchmarks:[benchmark], problem:[problem]};
  const made = kit.checkPackJson(pack);
  assert.equal(made.ok, true, statement);
  Object.assign(problem, made.results[0].lesson);
  const report = kit.checkPackJson(pack);
  assert.equal(report.ok, true, statement);
  const [result] = JSON.parse(JSON.stringify(reportToKitResults(report,pack)));
  assert.deepEqual(result.derivation, made.results[0].derivation);
  assert.deepEqual(result.worked, result.derivation.answer);
  assert.equal(result.derivation.input, statement);
  assert.equal(result.derivation.benchmark, benchmark);
  assert.deepEqual(problem.response,{kind:"set"});
  for (const lang of pack.langs) {
    assert.equal(problem.hints[lang].length, 3);
    assert.ok(problem.solution[lang].at(-1).includes("{}"));
  }
  return {pack, problem, result, right: s => Core.gradeTyped(problem,s,{result})==="right"};
}

export function runGrid() {
  const rows = [];
  for (const e of [2,3]) for (let n=e===2?0:-125; n<=(e===2?225:125); ++n) {
    const integers = Array.from({length:31}, (_,i)=>i-15).filter(k=>k**e===n);
    const factor = Array.from({length:15}, (_,i)=>15-i).find(k=>n%(k**e)===0);
    const poly = kit.evalDsl('solve(P("x^'+e+(n<0?"+":"-")+Math.abs(n)+'"))');
    assert.equal(poly.ok,true);
    for (const statement of ["x^"+e+"="+n, n+" = t^"+e]) {
      const {problem, result, right} = exercise(statement);
      const d = result.derivation;
      assert.equal(d.exponent,e);
      assert.equal(d.target,n);
      assert.equal(d.variable,statement.startsWith("x")?"x":"t");
      assert.deepEqual(result.worked, poly.value,statement);
      assert.equal(result.worked.value.length,e===2 && n!==0 ? 2:1);
      if(integers.length){
        assert.deepEqual(result.worked.value,integers.map(k=>({kind:"rational",value:String(k)})),statement);
        assert.ok(right([...integers].reverse().join(", ")),statement);
      } else if(factor>1) {
        const product=n+" = "+(n<0?"(-"+factor+")":factor)+"^"+e+" \\cdot "+Math.abs(n)/(factor**e);
        for(const lang of ["en","es"]){
          assert.ok(problem.solution[lang].some(s=>s.includes(product)),statement+" needs "+product);
        }
      }
      assert.ok(right(problem.answer),statement+" printed "+problem.answer);
      assert.ok(right(e===2 ? (n===0?"0":"±√"+n) : "∛("+n+")"),statement);
      assert.ok(!right(statement),statement);
      assert.ok(!right(e===2 ? "√"+(n||1) : "∛("+(n+1)+")"),statement);
      assert.ok(!right(problem.answer+", "+problem.answer),statement);
      // Both orders also exercise the compact byte parser and wider notation.
      const other = kit.powerLesson(statement.includes(" ") ? statement.replaceAll(" ", "") : " "+statement);
      assert.equal(other.ok,true,statement);
      assert.deepEqual(other.derivation.answer,result.worked,statement);
      rows.push({statement,exponent:e,target:n,variable:d.variable,answer:problem.answer,
        roots:result.worked.value,integer:integers.length>0});
    }
  }
  assert.equal(rows.length,954);
  assert.equal(rows.filter(r=>r.integer).length,54);
  return rows;
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  process.stdout.write(JSON.stringify(runGrid())+"\n");
}

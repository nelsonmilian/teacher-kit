// Each computation is performed locally by two distinct engines. Require
// confirmed keys as well as agreement, and try plausible wrong answers.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { loadKitWasm, reportToKitResults } from "../../src/kit_check.mjs";
const K = createRequire(import.meta.url)("../core.js");
const wasm = await loadKitWasm();

const problems = [
  ["Square π.", {}, "PI.pow(2)", "PI^2", "\\pi^2", ["\\pi", "9.8696044"]],
  ["Evaluate ln(8) divided by ln(2).", {a:8,b:2}, "ln(given.a).div(ln(given.b))", "ln(given.a)/ln(given.b)", "3", ["1/3", "4"]],
  ["Evaluate the logarithm of 5 to base 3.", {a:5,b:3}, "log(given.a,given.b)", "log(given.a,given.b)", "\\log_{3} 5", ["\\log_{5} 3", "1.465"]],
  ["Solve x^3 = 2 in the reals.", {a:2}, "P(1,0,0,-given.a).roots()", "solve(P(1,0,0,-given.a))", "\\sqrt[3]{2}", ["-\\sqrt[3]{2}", "1.26"]],
  ["Solve x^2 + 2 = 0 over the complex numbers.", {a:2}, "P(1,0,given.a).complexRoots()", "solve_complex(P(1,0,given.a))",
    "-i\\sqrt{2}, i\\sqrt{2}", ["-i\\sqrt{2}", "i\\sqrt{2}, i\\sqrt{2}", "-\\sqrt{2}, \\sqrt{2}"]],
  ["Find the 3rd root of -2.", {a:-2}, "root(given.a,3)", "root(given.a,3)", "-\\sqrt[3]{2}", ["\\sqrt[3]{2}"]],
  ["Round π squared to 2 places.", {}, "rounded(PI.pow(2),0.01)", "round(PI^2,2)", "9.87", ["9.86"]],
  ["Use a fractional exponent for the cube root of 2.", {a:2}, "root(given.a,3)", "root(given.a,3)", "2^(1/3)", ["2^1/3", "2^(2/3)"]],
  ["Solve x^2 = 2.", {a:2}, "P(1,0,-given.a).roots()", "solve(P(1,0,-given.a))", "±√2", ["√2", "±√3"]],
  ["Solve x^2 = x.", {}, "P(1,-1,0).roots()", "solve(P(1,-1,0))", "1,0", ["1,000", "0, 0"]],
  ["Solve x^3 = 2x.", {a:2}, "P(1,0,-given.a,0).roots()", "solve(P(1,0,-given.a,0))", "0,±√2", ["±√2,±0", "0,√2"]],
  ["Solve x^6 + x^2 + 1 = 0 over the reals.", {}, "SetOf(P(1,0,0,0,1,0,1).roots())",
    "solve(P(1,0,0,0,1,0,1))", "∅", ["", "0", "{0}"]],
  ["Solve x^2 = -2.", {a:2}, "P(1,0,given.a).complexRoots()", "solve_complex(P(1,0,given.a))",
    "\\pm i\\sqrt{2}", ["±√2", "±i√2, i√2"]],
  ["Take the reciprocal of π.", {}, "F(1).div(PI)", "1/PI", "1/π", ["π", "\\frac{2}{2\\pi}"]],
];
for (const [text,given,js,dsl,key,wrong] of problems) {
  test(text, () => {
    for (const answer of [key,...wrong]) {
      const item = {id:"exact",text:{en:text},given,answer,show_as: text.startsWith("Round") ? "decimal" : "math"};
      const j = K.checkPack({langs:["en"],problem:[{...item,check:"return "+js+";"}]})[0];
      const r = reportToKitResults(wasm.checkPackJson({checker:"dsl",langs:["en"],problem:[{...item,check:dsl}]}))[0];
      for (const [lang,result] of [["JS",j],["Rust",r]]) {
        assert.equal(result.ok, answer === key, lang+" "+answer+" "+JSON.stringify(result.notes));
      }
    }
  });
}

test("the page can print and reuse intermediate exact results", () => {
  const result = wasm.evalDsl('let a = keep("a", PI^2, "math")\na / PI == PI');
  assert.equal(result.ok, true, result.error);
  assert.equal(result.value.value, true);
  assert.equal(result.kept.a.math, true);
  assert.equal(result.kept.a.expression, true);
  assert.match(result.kept.a.tex,/^\\pi\^\{?2\}?$/);
});

test("a correct key does not hide a false numerical step", () => {
  for (const [line, wrong] of [
    ["\\pi^2 = 9.87", true], ["π² = 9.87", true], ["\\pi = 3.14", true],
    ["0^0 = 1", true], ["(3-3)^0 = 1", true], ["3^0 = 1", false], ["0^3 = 0", false], ["x^0 = 1", false],
    ["\\sqrt[3]{2} = 1.26", true], ["∛8 = 3", true], ["\\log_{2} 8 = 4", true],
    ["\\frac{\\ln 8}{\\ln 2} = 4", true], ["\\ln(8)/\\ln(2) = 4", true],
    ["\\pi^2 \\approx 9.87", false], ["\\pi^2 = \\pi\\times\\pi", false],
    ["∛8 = 2", false], ["\\frac{\\ln 8}{\\ln 2} = 3", false], ["\\log_{2} 8 = 3", false],
    ["\\ln x = 5", false], ["x^2 = 5", false], ["i^2 = 25", false],
  ]) {
    const step = "\\(" + line + "\\)";
    const p = {id:"q", text:{en:"What is 2 + 2?"}, check:"2+2", answer:"4", solution:{en:[step, "{}"]}};
    const result = reportToKitResults(wasm.checkPackJson({checker:"dsl", langs:["en"], problem:[p]}))[0];
    assert.ok(result.ok, result.notes.join(" "));
    assert.equal(result.doubts.length, Number(wrong), "Rust " + line);
    assert.equal(K.typedWrong(step).length, Number(wrong), "JS " + line);
  }
});

test("exact expressions still reject undefined math and copying constants", () => {
  for (const [js, dsl] of [["F(0)", "0"], ["PI.sub(PI)", "(PI-PI)"], ["Complex(0,0)", "Complex(0,0)"]]) {
    assert.match(K.runCheck("return "+js+".pow(0);").error, /0 to the power 0/);
    assert.match(wasm.evalDsl(dsl+"^0").error, /0 to the power 0/);
  }
  for (const expr of ["ln(0)", "log(-1, 2)", "log(2, 1)", "root(-2, 4)", "PI/(ln(8) - 3*ln(2))",
                      "1/(PI^2-PI*PI)", "0/(E-E)", "solve_complex(P(1,0,-3,1))"]) {
    assert.equal(wasm.evalDsl(expr).ok,false,expr);
  }
  const item = {id:"e", text:{en:"Evaluate."}, check:"E", answer:"e", show_as:"math"};
  const result = reportToKitResults(wasm.checkPackJson({checker:"dsl",langs:["en"],problem:[item]}))[0];
  assert.equal(result.ok,false);
  assert.match(result.notes.join(" "),/writes the answer/);
});

// Use the key the page actually printed, including the JS choice of
// common denominators, factor order and signs. Neither engine may pass
// a changed root, an added term or an approximate stand-in.
test("the DSL accepts the page's exact keys across notation choices", () => {
  const pairs = [
    ["PI.pow(2)", "PI^2"], ["PI.mul(root(2))", "PI*sqrt(2)"], ["PI.div(root(3))", "PI/sqrt(3)"],
    ["PI.pow(-1)", "PI^(-1)"], ["F(1).div(PI.add(1))", "1 / (1 + PI)"],
    ["root(PI)", "sqrt(PI)"], ["root(PI.mul(2))", "sqrt(2*PI)"],
    ["root(PI,3)", "root(PI,3)"], ["PI.pow(F(3,4))","PI^(3/4)"],
    ["root(F(1,2).div(PI))", "sqrt(1/(2*PI))"], ["exp(ln(PI).neg())", "exp(-ln(PI))"],
    ["ln(F(2,3))", "ln(2/3)"], ["ln(F(2,5))", "ln(2/5)"], ["ln(F(3,4))", "ln(3/4)"],
    ["log(8,3)", "log(8,3)"], ["log(3,2).mul(PI)", "log(3,2)*PI"],
    ["root(F(3).sub(root(2).mul(2)))", "sqrt(3-2*sqrt(2))"],
    ["root(F(3).add(root(2).mul(2)))", "sqrt(3+2*sqrt(2))"],
    ["root(F(2).add(root(3)))", "sqrt(2+sqrt(3))"],
    ["F(1).div(root(2).add(root(3)).add(root(5)))", "1/(sqrt(2)+sqrt(3)+sqrt(5))"],
    ["PI.add(1).pow(2)", "(PI+1)^2"], ["E.add(PI).pow(2)", "(E+PI)^2"],
    ["ln(12).sub(ln(3))", "ln(12)-ln(3)"], ["ln(12)", "ln(12)"], ["ln(2).add(ln(3))", "ln(2)+ln(3)"],
    ["ln(2).pow(2).add(PI.mul(ln(3)))", "ln(2)^2 + PI*ln(3)"], ["log(5,3)", "log(5,3)"],
    ["log(3,10)", "log(3,10)"], ["ln(8).div(ln(2))", "ln(8)/ln(2)"], ["exp(F(1,2))", "exp(1/2)"],
    ["ln(PI)", "ln(PI)"], ["ln(E.div(PI))", "ln(E/PI)"], ["ln(PI.pow(-1))", "ln(PI^-1)"],
    ["ln(root(2))", "ln(sqrt(2))"], ["ln(F(1,2))", "ln(1/2)"], ["exp(3)", "exp(3)"],
    ["P(1,0,2).complexRoots()", "solve_complex(P(1,0,2))"], ["P(1,1,1).complexRoots()", "solve_complex(P(1,1,1))"],
    ["P(1,0,0,-2).roots()", "solve(P(1,0,0,-2))"], ["P(1,0,0,-2).complexRoots()", "solve_complex(P(1,0,0,-2))"],
    ["P(1,0,0,0,1).complexRoots()", "solve_complex(P(1,0,0,0,1))"],
    ["P(1,0,-5,0,6).roots()", "solve(P(1,0,-5,0,6))"],
    ["P(1,0,-3,0,1).roots()", "solve(P(1,0,-3,0,1))"],
    ["P(1,-2,-7,12,7,-2,-1).roots()", "solve(P(1,-2,-7,12,7,-2,-1))"],
    ["P(1,-2,-1).mul(P(1,0,0,-14,0,0,-1)).roots()", "solve(P(1,-2,-1)*P(1,0,0,-14,0,0,-1))"],
    ["P(1,2,2).mul(P(1,0,0,-4,0,0,8)).complexRoots()", "solve_complex(P(1,2,2)*P(1,0,0,-4,0,0,8))"],
    ["P(1,0,1,0,1).complexRoots()", "solve_complex(P(1,0,1,0,1))"],
    ["P(1,0,-1,0,1).complexRoots()", "solve_complex(P(1,0,-1,0,1))"],
    ["P(1,0,1,0,2).complexRoots()", "solve_complex(P(1,0,1,0,2))"],
    ["P(1,0,0,-1,0,0,-1).roots()", "solve(P(1,0,0,-1,0,0,-1))"],
    ["P(1,0,0,-1,0,0,-1).complexRoots()", "solve_complex(P(1,0,0,-1,0,0,-1))"],
    ...["1,1,1,1,1", "1,-1,1,-1,1", "1,-1,-1,-2,-6", "1,2,5,4,4", "1,0,-2,-2,0,4",
      "1,0,0,-2,0,0,2", "1,0,0,2,0,0,2", "1,0,0,0,1,0,0,0,1", "1,0,0,0,-3,0,0,0,1",
      "1,0,0,-5,0,0,8,0,0,-4"].map(p => ["P("+p+").complexRoots()", "solve_complex(P("+p+"))"]),
    ["root(F(1).add(root(2)),3)", "root(1+sqrt(2),3)"],
    ["root(F(1).add(root(2)),3).pow(2)", "root(1+sqrt(2),3)^2"],
    ["root(F(1).sub(root(2)),3)", "root(1-sqrt(2),3)"],
    ["root(F(1).add(root(2)),4)", "root(1+sqrt(2),4)"],
    ["E.pow(ln(2))", "E^ln(2)"],
    ["root(2,3).mul(root(3))", "root(2,3)*sqrt(3)"], ["root(3).mul(root(3,3))", "sqrt(3)*root(3,3)"],
    ["F(1).div(root(3,3))", "1/root(3,3)"],
    ...[3,7.5,15,18,22.5,30,36,45,60,72,75].flatMap(a =>
      ["sin","cos","tan"].map(f => [f+"(degrees("+a+"))", f+"("+a+")"])),
  ];
  const misses = [];
  for (const [js,dsl] of pairs) {
    const j = K.runCheck("return "+js+";");
    assert.equal(j.error,undefined,js);
    const key = K.show(j.value);
    const worked = wasm.evalDsl(dsl);
    assert.equal(worked.ok,true,dsl);
    for (const field of ["latex","formatted"]) {
      if (!K.same(worked[field],j.value,"math")) misses.push(["JS reading Rust",dsl,worked[field]]);
    }
    for (const answer of [key, key+" + 1"]) {
      const p = {id:"key", text:{en:"Find the exact result."}, show_as:"math", answer, check:dsl};
      const result = reportToKitResults(wasm.checkPackJson({checker:"dsl",langs:["en"],problem:[p]}))[0];
      if (result.ok !== (answer === key)) misses.push([dsl,answer,result.notes]);
    }
  }
  assert.deepEqual(misses, []);
});

test("an exact answer still has to be simplified", () => {
  for (const [check, answer] of [
    ["PI^2","ππ"], ["PI^2","π^2 + 0"], ["PI^2","π^2 + 1 - 1"], ["PI^2","π^20"],
    ["PI^2","1π²"], ["PI^2","2π²/2"], ["PI^2","\\frac{2\\pi^2}{2}"], ["sqrt(6)", "√2√3"],
    ["ln(2)^2", "\\ln 2^2"],
    ["ln(4)", "ln(2) + ln(2)"], ["sqrt(8)","√8"], ["sqrt(8)","√2 + √2"],
    ["root(2,3)", "root(16,3)/2"], ["root(2,3)", "1.2599210498948732"],
    ["sqrt(2)", "sqrt(2) garbage"], ["sqrt(2)", "sqrt(2); return 1"],
    ["log(5,3)", "\\log_{5} 3"], ["exp(2)", "e^2/0"],
  ]) {
    const p = {id:"q", text:{en:"Simplify."}, show_as:"math", check, answer};
    const result = reportToKitResults(wasm.checkPackJson({checker:"dsl",langs:["en"],problem:[p]}))[0];
    assert.equal(result.ok,false,check+" accepted "+answer);
  }
});

test("expanded special-angle keys still require every term and sign", () => {
  for (const angle of [0.75, 1.5, 2.25, 4.5]) {
    for (const name of ["tan", "cot", "sec", "csc"]) {
      const check = name + "(" + angle + ")";
      const worked = K.runCheck("return " + name + "(degrees(" + angle + "));");
      assert.equal(worked.error, undefined, check);
      const rust = wasm.evalDsl(check);
      assert.ok(rust.ok, rust.error);
      for (const text of [rust.formatted, rust.latex]) {
        assert.ok(K.same(text, worked.value, "math"), "Reading the Rust key for " + check);
      }
      const key = K.show(worked.value);
      for (const answer of [key, key.replace(/ [+-] /, sign => sign === " + " ? " - " : " + ")]) {
        const p = {id:"trig", text:{en:"Find the exact result."}, show_as:"math", answer, check};
        const result = reportToKitResults(wasm.checkPackJson({checker:"dsl", langs:["en"], problem:[p]}))[0];
        assert.equal(result.ok, answer === key, check);
      }
    }
  }
});

test("a superscript in a checked π power has the same meaning on the key and at the keyboard", () => {
  const item = {answer:"\\pi^2",show_as:"math"};
  const result = K.runCheck("return PI.pow(2);");
  for (const answer of ["π²","π^2","\\pi^2","\\pi^{2}"]) {
    assert.equal(K.same(answer,result.value,"math"),true,answer);
    assert.equal(K.gradeTyped(item,answer),"right",answer);
  }
  for (const answer of ["π³","π²³","π²0","π^20","π^3²","9.87","π ²"]) {
    assert.equal(K.same(answer,result.value,"math"),false,answer);
    assert.equal(K.gradeTyped(item,answer),"notYet",answer);
  }
});

test("a checked exact key accepts the same written numbers at the keyboard", () => {
  for (const [js, dsl, answer, right, wrong] of [
    ["P(1,0,0,-2).roots()", "solve(P(1,0,0,-2))", "\\sqrt[3]{2}",
      ["∛2", "2^(1/3)", "2^{\\frac{1}{3}}"], ["√2", "2^1/3", "1.2599210498948732", "$∛2"]],
    ["P(1,0,2).complexRoots()", "solve_complex(P(1,0,2))", "-i\\sqrt{2}, i\\sqrt{2}",
      ["±i√2", "√2i, -√2i"], ["±√2", "i√2", "√2i, i√2", "±x√2"]],
    ["root(2).add(1)", "sqrt(2)+1", "1 + \\sqrt{2}",
      ["√2+1"], ["√(3+2√2)", "√2-1", "x-x+1+√2", "√2+1°"]],
    ["ln(F(2,3))", "ln(2/3)", "\\ln(\\frac{2}{3})",
      ["ln(2/3)"], ["ln(3/2)", "ln(0.67)", "ln(2/3)+x-x"]],
    ["log(5,3)", "log(5,3)", "\\log_{3} 5",
      ["ln(5)/ln(3)"], ["ln(3)/ln(5)", "log_5(3)", "1.464974", "ln(5)/ln(3)+1/0"]],
    ["PI.pow(2)", "PI^2", "\\pi^2",
      ["π²"], ["ππ", "1π²", "π ²", "π²0", "π^20", "π²+0", "π²°", "π^(2+x-x)"]],
  ]) {
    const p = {id:"q", text:{en:"Evaluate."}, answer, show_as:"math"};
    const j = K.checkPack({langs:["en"], problem:[{...p,check:"return "+js+";"}]})[0];
    const r = reportToKitResults(wasm.checkPackJson({checker:"dsl", langs:["en"], problem:[{...p,check:dsl}]}))[0];
    for (const result of [j, r]) {
      assert.ok(result.ok, result.notes.join(" "));
      for (const typed of [...right, ...wrong]) {
        assert.equal(K.gradeTyped(p, typed, {result}), right.includes(typed) ? "right" : "notYet",
          answer + " graded " + typed);
      }
    }
  }
});

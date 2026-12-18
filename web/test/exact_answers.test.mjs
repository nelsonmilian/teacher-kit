// Exact answers (π, roots, logarithms, exact roots of polynomials, special angles) checked by the math engine, and
// graded at the answer box from its result. Each key has to be confirmed, and plausible wrong answers refused.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { loadMathEngineWasm, reportToKitResults } from "../../src/math_engine.mjs";
const K = createRequire(import.meta.url)("../core.js");
const wasm = await loadMathEngineWasm();
const checked = (problem) => reportToKitResults(wasm.checkPackJson({checker:"dsl", langs:["en"], problem:[problem]}))[0];

const problems = [
  ["Square π.", {}, "PI^2", "\\pi^2", ["\\pi", "9.8696044"]],
  ["Evaluate ln(8) divided by ln(2).", {a:8,b:2}, "ln(given.a)/ln(given.b)", "3", ["1/3", "4"]],
  ["Evaluate the logarithm of 5 to base 3.", {a:5,b:3}, "log(given.a,given.b)", "\\log_{3} 5", ["\\log_{5} 3", "1.465"]],
  ["Solve x^3 = 2 in the reals.", {a:2}, "solve(P(1,0,0,-given.a))", "\\sqrt[3]{2}", ["-\\sqrt[3]{2}", "1.26"]],
  ["Solve x^2 + 2 = 0 over the complex numbers.", {a:2}, "solve_complex(P(1,0,given.a))",
    "-i\\sqrt{2}, i\\sqrt{2}", ["-i\\sqrt{2}", "i\\sqrt{2}, i\\sqrt{2}", "-\\sqrt{2}, \\sqrt{2}"]],
  ["Find the 3rd root of -2.", {a:-2}, "root(given.a,3)", "-\\sqrt[3]{2}", ["\\sqrt[3]{2}"]],
  ["Round π squared to 2 places.", {}, "round(PI^2,2)", "9.87", ["9.86"]],
  ["Use a fractional exponent for the cube root of 2.", {a:2}, "root(given.a,3)", "2^(1/3)", ["2^1/3", "2^(2/3)"]],
  ["Solve x^2 = 2.", {a:2}, "solve(P(1,0,-given.a))", "±√2", ["√2", "±√3"]],
  ["Solve x^2 = x.", {}, "solve(P(1,-1,0))", "1,0", ["1,000", "0, 0"]],
  ["Solve x^3 = 2x.", {a:2}, "solve(P(1,0,-given.a,0))", "0,±√2", ["±√2,±0", "0,√2"]],
  ["Solve x^6 + x^2 + 1 = 0 over the reals.", {}, "solve(P(1,0,0,0,1,0,1))", "∅", ["", "0", "{0}"]],
  ["Solve x^2 = -2.", {a:2}, "solve_complex(P(1,0,given.a))", "\\pm i\\sqrt{2}", ["±√2", "±i√2, i√2"]],
  ["Take the reciprocal of π.", {}, "1/PI", "1/π", ["π", "\\frac{2}{2\\pi}"]],
];
for (const [text,given,check,key,wrong] of problems) {
  test(text, () => {
    for (const answer of [key,...wrong]) {
      const result = checked({id:"exact",text:{en:text},given,answer,check,show_as: text.startsWith("Round") ? "decimal" : "math"});
      assert.equal(result.ok, answer === key, answer+" "+JSON.stringify(result.notes));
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
    const result = checked({id:"q", text:{en:"What is 2 + 2?"}, check:"2+2", answer:"4", solution:{en:[step, "{}"]}});
    assert.ok(result.ok, result.notes.join(" "));
    assert.equal(result.doubts.length, Number(wrong), "engine " + line);
    assert.equal(K.typedWrong(step).length, Number(wrong), "page " + line);
  }
});

test("exact expressions still reject undefined math and copying constants", () => {
  for (const zero of ["0", "(PI-PI)", "Complex(0,0)"]) {
    assert.match(wasm.evalDsl(zero+"^0").error, /0 to the power 0/);
  }
  for (const expr of ["ln(0)", "log(-1, 2)", "log(2, 1)", "root(-2, 4)", "PI/(ln(8) - 3*ln(2))",
                      "1/(PI^2-PI*PI)", "0/(E-E)", "solve_complex(P(1,0,-3,1))"]) {
    assert.equal(wasm.evalDsl(expr).ok,false,expr);
  }
  const result = checked({id:"e", text:{en:"Evaluate."}, check:"E", answer:"e", show_as:"math"});
  assert.equal(result.ok,false);
  assert.match(result.notes.join(" "),/writes the answer/);
});

// Take the key the engine prints, in its plain writing and in LaTeX, with its own choice of common denominators,
// factor order and signs. The check has to accept that key as the stated answer, and refuse it with a term added:
// no changed root, added term or approximate stand-in passes.
// Other writings of the same keys, as the page printed them before the math engine did: each is accepted as the
// stated answer and refused with a term added, as the engine's own writings are.
const ALSO_WRITTEN = {
  "PI^2": "\\pi^2",
  "PI*sqrt(2)": "\\pi\\sqrt{2}",
  "PI/sqrt(3)": "\\frac{\\pi\\sqrt{3}}{3}",
  "PI^(3/4)": "\\sqrt[4]{\\pi^3}",
  "ln(2/3)": "\\ln\\left(\\frac{2}{3}\\right)",
  "ln(2/5)": "\\ln 0.4",
  "ln(3/4)": "\\ln\\left(\\frac{3}{4}\\right)",
  "log(8,3)": "3\\log_{3} 2",
  "log(3,2)*PI": "\\pi\\log_{2} 3",
  "sqrt(2+sqrt(3))": "\\frac{\\sqrt{2} + \\sqrt{6}}{2}",
  "1/(sqrt(2)+sqrt(3)+sqrt(5))": "\\frac{3\\sqrt{2} + 2\\sqrt{3} - \\sqrt{30}}{12}",
  "(PI+1)^2": "1 + 2\\pi + \\pi^2",
  "(E+PI)^2": "2\\pi e + e^{2} + \\pi^2",
  "ln(12)-ln(3)": "2\\ln 2",
  "ln(2)^2 + PI*ln(3)": "\\ln^{2} 2 + \\pi\\ln 3",
  "log(5,3)": "\\log_{3} 5",
  "log(3,10)": "\\log 3",
  "ln(PI)": "\\ln\\pi",
  "ln(E/PI)": "1 - \\ln\\pi",
  "ln(PI^-1)": "-\\ln\\pi",
  "ln(sqrt(2))": "\\frac{1}{2}\\ln 2",
  "solve_complex(P(1,0,2))": "-i\\sqrt{2}, i\\sqrt{2}",
  "solve_complex(P(1,1,1))": "-\\frac{1}{2} - \\frac{\\sqrt{3}}{2}i, -\\frac{1}{2} + \\frac{\\sqrt{3}}{2}i",
  "solve_complex(P(1,0,0,-2))": "\\sqrt[3]{2}, \\frac{-\\sqrt[3]{2}}{2} - \\frac{\\sqrt{3}\\sqrt[3]{2}}{2}i, \\frac{-\\sqrt[3]{2}}{2} + \\frac{\\sqrt{3}\\sqrt[3]{2}}{2}i",
  "solve_complex(P(1,0,0,0,1))": "-\\frac{\\sqrt{2}}{2} - \\frac{\\sqrt{2}}{2}i, -\\frac{\\sqrt{2}}{2} + \\frac{\\sqrt{2}}{2}i, \\frac{\\sqrt{2}}{2} - \\frac{\\sqrt{2}}{2}i, \\frac{\\sqrt{2}}{2} + \\frac{\\sqrt{2}}{2}i",
  "solve(P(1,0,-3,0,1))": "\\frac{-1 - \\sqrt{5}}{2}, \\frac{1 - \\sqrt{5}}{2}, \\frac{-1 + \\sqrt{5}}{2}, \\frac{1 + \\sqrt{5}}{2}",
  "solve_complex(P(1,2,2)*P(1,0,0,-4,0,0,8))": "-1 - i, -1 + i, \\frac{1 - \\sqrt{3}}{2} - \\frac{1 + \\sqrt{3}}{2}i, \\frac{1 - \\sqrt{3}}{2} + \\frac{1 + \\sqrt{3}}{2}i, \\frac{1 + \\sqrt{3}}{2} - \\frac{-1 + \\sqrt{3}}{2}i, \\frac{1 + \\sqrt{3}}{2} + \\frac{-1 + \\sqrt{3}}{2}i",
  "solve_complex(P(1,0,1,0,1))": "-\\frac{1}{2} - \\frac{\\sqrt{3}}{2}i, -\\frac{1}{2} + \\frac{\\sqrt{3}}{2}i, \\frac{1}{2} - \\frac{\\sqrt{3}}{2}i, \\frac{1}{2} + \\frac{\\sqrt{3}}{2}i",
  "solve_complex(P(1,0,-1,0,1))": "-\\frac{\\sqrt{3}}{2} - \\frac{1}{2}i, -\\frac{\\sqrt{3}}{2} + \\frac{1}{2}i, \\frac{\\sqrt{3}}{2} - \\frac{1}{2}i, \\frac{\\sqrt{3}}{2} + \\frac{1}{2}i",
  "solve_complex(P(1,0,1,0,2))": "\\frac{-\\sqrt{2\\sqrt{2} - 1}}{2} - \\frac{\\sqrt{1 + 2\\sqrt{2}}}{2}i, \\frac{-\\sqrt{2\\sqrt{2} - 1}}{2} + \\frac{\\sqrt{1 + 2\\sqrt{2}}}{2}i, \\frac{\\sqrt{2\\sqrt{2} - 1}}{2} - \\frac{\\sqrt{1 + 2\\sqrt{2}}}{2}i, \\frac{\\sqrt{2\\sqrt{2} - 1}}{2} + \\frac{\\sqrt{1 + 2\\sqrt{2}}}{2}i",
  "solve(P(1,0,0,-1,0,0,-1))": "\\frac{-\\sqrt[3]{4\\sqrt{5} - 4}}{2}, \\frac{\\sqrt[3]{4 + 4\\sqrt{5}}}{2}",
  "solve_complex(P(1,0,0,-1,0,0,-1))": "\\frac{-\\sqrt[3]{4\\sqrt{5} - 4}}{2}, \\frac{\\sqrt[3]{4 + 4\\sqrt{5}}}{2}, \\frac{-\\sqrt[3]{4 + 4\\sqrt{5}}}{4} - \\frac{\\sqrt{3}\\sqrt[3]{4 + 4\\sqrt{5}}}{4}i, \\frac{-\\sqrt[3]{4 + 4\\sqrt{5}}}{4} + \\frac{\\sqrt{3}\\sqrt[3]{4 + 4\\sqrt{5}}}{4}i, \\frac{\\sqrt[3]{4\\sqrt{5} - 4}}{4} - \\frac{\\sqrt{3}\\sqrt[3]{4\\sqrt{5} - 4}}{4}i, \\frac{\\sqrt[3]{4\\sqrt{5} - 4}}{4} + \\frac{\\sqrt{3}\\sqrt[3]{4\\sqrt{5} - 4}}{4}i",
  "solve_complex(P(1,1,1,1,1))": "\\frac{-1 - \\sqrt{5}}{4} - \\frac{\\sqrt{10 - 2\\sqrt{5}}}{4}i, \\frac{-1 - \\sqrt{5}}{4} + \\frac{\\sqrt{10 - 2\\sqrt{5}}}{4}i, \\frac{-1 + \\sqrt{5}}{4} - \\frac{\\sqrt{10 + 2\\sqrt{5}}}{4}i, \\frac{-1 + \\sqrt{5}}{4} + \\frac{\\sqrt{10 + 2\\sqrt{5}}}{4}i",
  "solve_complex(P(1,-1,1,-1,1))": "\\frac{1 - \\sqrt{5}}{4} - \\frac{\\sqrt{10 + 2\\sqrt{5}}}{4}i, \\frac{1 - \\sqrt{5}}{4} + \\frac{\\sqrt{10 + 2\\sqrt{5}}}{4}i, \\frac{1 + \\sqrt{5}}{4} - \\frac{\\sqrt{10 - 2\\sqrt{5}}}{4}i, \\frac{1 + \\sqrt{5}}{4} + \\frac{\\sqrt{10 - 2\\sqrt{5}}}{4}i",
  "solve_complex(P(1,-1,-1,-2,-6))": "\\frac{1 - \\sqrt{13}}{2}, \\frac{1 + \\sqrt{13}}{2}, -i\\sqrt{2}, i\\sqrt{2}",
  "solve_complex(P(1,2,5,4,4))": "-\\frac{1}{2} - \\frac{\\sqrt{7}}{2}i, -\\frac{1}{2} + \\frac{\\sqrt{7}}{2}i",
  "solve_complex(P(1,0,-2,-2,0,4))": "-\\sqrt{2}, \\sqrt[3]{2}, \\sqrt{2}, \\frac{-\\sqrt[3]{2}}{2} - \\frac{\\sqrt{3}\\sqrt[3]{2}}{2}i, \\frac{-\\sqrt[3]{2}}{2} + \\frac{\\sqrt{3}\\sqrt[3]{2}}{2}i",
  "solve_complex(P(1,0,0,-2,0,0,2))": "\\frac{-\\sqrt[3]{4}}{2} - \\frac{\\sqrt[3]{4}}{2}i, \\frac{-\\sqrt[3]{4}}{2} + \\frac{\\sqrt[3]{4}}{2}i, \\frac{\\sqrt[3]{4} - \\sqrt{3}\\sqrt[3]{4}}{4} - \\frac{\\sqrt[3]{4} + \\sqrt{3}\\sqrt[3]{4}}{4}i, \\frac{\\sqrt[3]{4} - \\sqrt{3}\\sqrt[3]{4}}{4} + \\frac{\\sqrt[3]{4} + \\sqrt{3}\\sqrt[3]{4}}{4}i, \\frac{\\sqrt[3]{4} + \\sqrt{3}\\sqrt[3]{4}}{4} - \\frac{\\sqrt{3}\\sqrt[3]{4} - \\sqrt[3]{4}}{4}i, \\frac{\\sqrt[3]{4} + \\sqrt{3}\\sqrt[3]{4}}{4} + \\frac{\\sqrt{3}\\sqrt[3]{4} - \\sqrt[3]{4}}{4}i",
  "solve_complex(P(1,0,0,2,0,0,2))": "\\frac{-\\sqrt[3]{4} - \\sqrt{3}\\sqrt[3]{4}}{4} - \\frac{\\sqrt{3}\\sqrt[3]{4} - \\sqrt[3]{4}}{4}i, \\frac{-\\sqrt[3]{4} - \\sqrt{3}\\sqrt[3]{4}}{4} + \\frac{\\sqrt{3}\\sqrt[3]{4} - \\sqrt[3]{4}}{4}i, \\frac{\\sqrt{3}\\sqrt[3]{4} - \\sqrt[3]{4}}{4} - \\frac{\\sqrt[3]{4} + \\sqrt{3}\\sqrt[3]{4}}{4}i, \\frac{\\sqrt{3}\\sqrt[3]{4} - \\sqrt[3]{4}}{4} + \\frac{\\sqrt[3]{4} + \\sqrt{3}\\sqrt[3]{4}}{4}i, \\frac{\\sqrt[3]{4}}{2} - \\frac{\\sqrt[3]{4}}{2}i, \\frac{\\sqrt[3]{4}}{2} + \\frac{\\sqrt[3]{4}}{2}i",
  "solve_complex(P(1,0,0,0,1,0,0,0,1))": "-\\frac{\\sqrt{3}}{2} - \\frac{1}{2}i, -\\frac{\\sqrt{3}}{2} + \\frac{1}{2}i, -\\frac{1}{2} - \\frac{\\sqrt{3}}{2}i, -\\frac{1}{2} + \\frac{\\sqrt{3}}{2}i, \\frac{1}{2} - \\frac{\\sqrt{3}}{2}i, \\frac{1}{2} + \\frac{\\sqrt{3}}{2}i, \\frac{\\sqrt{3}}{2} - \\frac{1}{2}i, \\frac{\\sqrt{3}}{2} + \\frac{1}{2}i",
  "solve_complex(P(1,0,0,0,-3,0,0,0,1))": "\\frac{-\\sqrt{2 + 2\\sqrt{5}}}{2}, \\frac{-\\sqrt{2\\sqrt{5} - 2}}{2}, \\frac{\\sqrt{2\\sqrt{5} - 2}}{2}, \\frac{\\sqrt{2 + 2\\sqrt{5}}}{2}, -\\frac{\\sqrt{2 + 2\\sqrt{5}}}{2}i, -\\frac{\\sqrt{2\\sqrt{5} - 2}}{2}i, \\frac{\\sqrt{2\\sqrt{5} - 2}}{2}i, \\frac{\\sqrt{2 + 2\\sqrt{5}}}{2}i",
  "solve_complex(P(1,0,0,-5,0,0,8,0,0,-4))": "1, \\sqrt[3]{2}, \\frac{-\\sqrt[3]{2}}{2} - \\frac{\\sqrt{3}\\sqrt[3]{2}}{2}i, \\frac{-\\sqrt[3]{2}}{2} + \\frac{\\sqrt{3}\\sqrt[3]{2}}{2}i, -\\frac{1}{2} - \\frac{\\sqrt{3}}{2}i, -\\frac{1}{2} + \\frac{\\sqrt{3}}{2}i",
  "root(1+sqrt(2),3)^2": "(\\sqrt[3]{1 + \\sqrt{2}})^2",
  "root(1-sqrt(2),3)": "-\\sqrt[3]{\\sqrt{2} - 1}",
  "root(2,3)*sqrt(3)": "\\sqrt{3}\\sqrt[3]{2}",
  "sin(3)": "\\frac{\\sqrt{10} - \\sqrt{2} - \\sqrt{6} + \\sqrt{30} + 2\\sqrt{5 + \\sqrt{5}} - 2\\sqrt{15 + 3\\sqrt{5}}}{16}",
  "cos(3)": "\\frac{\\sqrt{2} - \\sqrt{6} - \\sqrt{10} + \\sqrt{30} + 2\\sqrt{5 + \\sqrt{5}} + 2\\sqrt{15 + 3\\sqrt{5}}}{16}",
  "tan(3)": "\\frac{8 - 6\\sqrt{3} + 4\\sqrt{5} - 2\\sqrt{15} - 3\\sqrt{10 + 2\\sqrt{5}} + \\sqrt{30 + 6\\sqrt{5}} - \\sqrt{50 + 10\\sqrt{5}} + \\sqrt{150 + 30\\sqrt{5}}}{4}",
  "tan(7.5)": "\\sqrt{2} - 2 - \\sqrt{3} + \\sqrt{6}",
  "sin(15)": "\\frac{\\sqrt{6} - \\sqrt{2}}{4}",
  "cos(15)": "\\frac{\\sqrt{2} + \\sqrt{6}}{4}",
  "sin(18)": "\\frac{-1 + \\sqrt{5}}{4}",
  "cos(36)": "\\frac{1 + \\sqrt{5}}{4}",
  "cos(72)": "\\frac{-1 + \\sqrt{5}}{4}",
  "sin(75)": "\\frac{\\sqrt{2} + \\sqrt{6}}{4}",
  "cos(75)": "\\frac{\\sqrt{6} - \\sqrt{2}}{4}",
};

test("an exact check accepts its own printed key in either writing", () => {
  const checks = [
    "PI^2", "PI*sqrt(2)", "PI/sqrt(3)", "PI^(-1)", "1 / (1 + PI)", "sqrt(PI)", "sqrt(2*PI)", "root(PI,3)", "PI^(3/4)",
    "sqrt(1/(2*PI))", "exp(-ln(PI))", "ln(2/3)", "ln(2/5)", "ln(3/4)", "log(8,3)", "log(3,2)*PI",
    "sqrt(3-2*sqrt(2))", "sqrt(3+2*sqrt(2))", "sqrt(2+sqrt(3))", "1/(sqrt(2)+sqrt(3)+sqrt(5))",
    "(PI+1)^2", "(E+PI)^2", "ln(12)-ln(3)", "ln(12)", "ln(2)+ln(3)", "ln(2)^2 + PI*ln(3)", "log(5,3)",
    "log(3,10)", "ln(8)/ln(2)", "exp(1/2)", "ln(PI)", "ln(E/PI)", "ln(PI^-1)", "ln(sqrt(2))", "ln(1/2)", "exp(3)",
    "solve_complex(P(1,0,2))", "solve_complex(P(1,1,1))", "solve(P(1,0,0,-2))", "solve_complex(P(1,0,0,-2))",
    "solve_complex(P(1,0,0,0,1))", "solve(P(1,0,-5,0,6))", "solve(P(1,0,-3,0,1))", "solve(P(1,-2,-7,12,7,-2,-1))",
    "solve(P(1,-2,-1)*P(1,0,0,-14,0,0,-1))", "solve_complex(P(1,2,2)*P(1,0,0,-4,0,0,8))",
    "solve_complex(P(1,0,1,0,1))", "solve_complex(P(1,0,-1,0,1))", "solve_complex(P(1,0,1,0,2))",
    "solve(P(1,0,0,-1,0,0,-1))", "solve_complex(P(1,0,0,-1,0,0,-1))",
    ...["1,1,1,1,1", "1,-1,1,-1,1", "1,-1,-1,-2,-6", "1,2,5,4,4", "1,0,-2,-2,0,4",
      "1,0,0,-2,0,0,2", "1,0,0,2,0,0,2", "1,0,0,0,1,0,0,0,1", "1,0,0,0,-3,0,0,0,1",
      "1,0,0,-5,0,0,8,0,0,-4"].map(p => "solve_complex(P("+p+"))"),
    "root(1+sqrt(2),3)", "root(1+sqrt(2),3)^2", "root(1-sqrt(2),3)", "root(1+sqrt(2),4)", "E^ln(2)",
    "root(2,3)*sqrt(3)", "sqrt(3)*root(3,3)", "1/root(3,3)",
    ...[3,7.5,15,18,22.5,30,36,45,60,72,75].flatMap(a => ["sin","cos","tan"].map(f => f+"("+a+")")),
  ];
  const misses = [];
  for (const check of checks) {
    const worked = wasm.evalDsl(check);
    assert.equal(worked.ok,true,check);
    for (const [field, key] of [["formatted", worked.formatted], ["latex", worked.latex], ["also written", ALSO_WRITTEN[check]]]) {
      if (key === undefined) continue;
      for (const answer of [key, key+" + 1"]) {
        const result = checked({id:"key", text:{en:"Find the exact result."}, show_as:"math", answer, check});
        if (result.ok !== (answer === key)) misses.push([check,field,answer,result.notes]);
      }
    }
  }
  assert.deepEqual(misses, []);
  assert.deepEqual(Object.keys(ALSO_WRITTEN).filter(check => !checks.includes(check)), []);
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
    const result = checked({id:"q", text:{en:"Simplify."}, show_as:"math", check, answer});
    assert.equal(result.ok,false,check+" accepted "+answer);
  }
});

test("expanded special-angle keys still require every term and sign", () => {
  for (const angle of [0.75, 1.5, 2.25, 4.5]) {
    for (const name of ["tan", "cot", "sec", "csc"]) {
      const check = name + "(" + angle + ")";
      const rust = wasm.evalDsl(check);
      assert.ok(rust.ok, rust.error);
      for (const key of [rust.formatted, rust.latex]) {
        const changed = key.replace(/ [+-] /, sign => sign === " + " ? " - " : " + ");
        assert.notEqual(changed, key, check + " has a sign to change: " + key);
        for (const answer of [key, changed]) {
          const result = checked({id:"trig", text:{en:"Find the exact result."}, show_as:"math", answer, check});
          assert.equal(result.ok, answer === key, check + " given " + answer);
        }
      }
    }
  }
});

test("a superscript in a checked π power has the same meaning on the key and at the keyboard", () => {
  const item = {answer:"\\pi^2",show_as:"math"};
  const stated = (answer) => checked({id:"q", text:{en:"Square π."}, check:"PI^2", answer, show_as:"math"}).ok;
  for (const answer of ["π²","π^2","\\pi^2","\\pi^{2}"]) {
    assert.equal(stated(answer),true,answer);
    assert.equal(K.gradeTyped(item,answer),"right",answer);
  }
  for (const answer of ["π³","π²³","π²0","π^20","π^3²","9.87","π ²"]) {
    assert.equal(stated(answer),false,answer);
    assert.equal(K.gradeTyped(item,answer),"notYet",answer);
  }
});

test("a checked exact key accepts the same written numbers at the keyboard", () => {
  for (const [check, answer, right, wrong] of [
    ["solve(P(1,0,0,-2))", "\\sqrt[3]{2}",
      ["∛2", "2^(1/3)", "2^{\\frac{1}{3}}"], ["√2", "2^1/3", "1.2599210498948732", "$∛2"]],
    ["solve_complex(P(1,0,2))", "-i\\sqrt{2}, i\\sqrt{2}",
      ["±i√2", "√2i, -√2i"], ["±√2", "i√2", "√2i, i√2", "±x√2"]],
    ["sqrt(2)+1", "1 + \\sqrt{2}",
      ["√2+1"], ["√(3+2√2)", "√2-1", "x-x+1+√2", "√2+1°"]],
    ["ln(2/3)", "\\ln(\\frac{2}{3})",
      ["ln(2/3)"], ["ln(3/2)", "ln(0.67)", "ln(2/3)+x-x"]],
    ["log(5,3)", "\\log_{3} 5",
      ["ln(5)/ln(3)"], ["ln(3)/ln(5)", "log_5(3)", "1.464974", "ln(5)/ln(3)+1/0"]],
    ["PI^2", "\\pi^2",
      ["π²"], ["ππ", "1π²", "π ²", "π²0", "π^20", "π²+0", "π²°", "π^(2+x-x)"]],
  ]) {
    const p = {id:"q", text:{en:"Evaluate."}, answer, show_as:"math"};
    const result = checked({...p, check});
    assert.ok(result.ok, result.notes.join(" "));
    for (const typed of [...right, ...wrong]) {
      assert.equal(K.gradeTyped(p, typed, {result}), right.includes(typed) ? "right" : "notYet",
        answer + " graded " + typed);
    }
  }
});

test("intervals, claims, exact tuples, sets, logic, relations, mixed LaTeX and expanded quotients are checked and graded", () => {
  const cases = [
    {
      name: "select with Interval",
      check: 'select([45, 55, 65], Interval(50, 60, "[]"))',
      problem: { id: "p1", text: { en: "Select." }, answer: "55" },
      grades: [["55", "right"], ["45", "notYet"]],
    },
    {
      name: "claim constant RHS variable alignment",
      check: 'claim(P("1 - p"), "<", P(1/2), Interval(1/2, 1, "()"))',
      problem: { id: "p2", text: { en: "Classify." }, answer: "always" },
      grades: [["always", "right"], ["sometimes", "notYet"]],
    },
    {
      name: "Vector with radical components",
      check: 'Vector(-10 * cos(PI/3), 10 * sin(PI/3))',
      problem: { id: "p3", text: { en: "Find the vector." }, answer: "\\langle -5, 5\\sqrt{3} \\rangle", show_as: "math" },
      grades: [["<-5, 5√3>", "right"], ["⟨-5, 5√3⟩", "right"], ["\\langle -5, 5\\sqrt{3} \\rangle", "right"], ["<5√3, -5>", "notYet"]],
    },
    {
      name: "maximum with pi endpoints",
      check: 'maximum(sin(P("x")).mul(63), 0, PI).value',
      problem: { id: "p4", text: { en: "Find the maximum." }, answer: "63" },
      grades: [["63", "right"], ["0", "notYet"]],
    },
    {
      name: "Repeating.div(PI/k)",
      check: 'acos.all(-1/2).div(PI/6).within(0, 12)',
      problem: { id: "p5", text: { en: "Solve." }, answer: "4, 8", response: { kind: "set" } },
      grades: [["4, 8", "right"], ["8, 4", "right"], ["4, 8, 12", "notYet"]],
    },
    {
      name: "multivariate polynomial division under response = expanded",
      check: '(P("x^2").at(record("x", P("x + h"))) - P("x^2")) / P("h")',
      problem: { id: "p6", text: { en: "Simplify." }, answer: "2x + h", show_as: "math", response: { kind: "expanded" } },
      grades: [["2x + h", "right"], ["h + 2x", "right"], ["x + x + h", "expanded"], ["2x", "notYet"]],
    },
    {
      name: "factored exact log sum",
      check: '4 * ln(2) + 4',
      problem: { id: "p7", text: { en: "Evaluate." }, answer: "4(\\ln 2 + 1)", show_as: "math" },
      grades: [["4(\\ln 2 + 1)", "right"], ["4 + 4\\ln 2", "right"], ["4ln(2)+4", "right"], ["4ln(2)", "notYet"]],
    },
    {
      name: "holes single-point coordinates",
      check: 'holes(P("x^2 - 9"), P("x^2 - 2x - 3"))',
      problem: { id: "p8", text: { en: "Find the hole." }, answer: "(3, 3/2)", show_as: "math" },
      grades: [["(3, 1.5)", "right"], ["(3, 6/4)", "right"], ["\\left(3, \\frac{3}{2}\\right)", "right"], ["(3/2, 3)", "notYet"]],
    },
    {
      name: "braced single-point set keeps set semantics",
      check: 'SetOf(Point(1 + 2, 3/2))',
      problem: { id: "p8b", text: { en: "Write the singleton set." }, answer: "\\{(3, 3/2)\\}", show_as: "math" },
      grades: [["{(3, 3/2)}", "right"], ["{(3/2, 3)}", "notYet"]],
    },
    {
      name: "exact_point with pi and \\left...\\right",
      check: 'Point(3 + 3, 2 * PI / 3)',
      problem: { id: "p9", text: { en: "Convert to polar." }, answer: "\\left(6, \\frac{2\\pi}{3}\\right)", show_as: "math" },
      grades: [["(6, 2\\pi/3)", "right"], ["(6, 2pi/3)", "right"], ["(6, 2π/3)", "right"], ["\\left(6, \\frac{2\\pi}{3}\\right)", "right"], ["(2pi/3, 6)", "notYet"]],
    },
    {
      name: "SetOf with bare answer under response = set",
      check: 'SetOf(2 * 4, 2 * 9)',
      problem: { id: "p10", text: { en: "List the values." }, answer: "8, 18", response: { kind: "set" } },
      grades: [["8, 18", "right"], ["18, 8", "right"], ["{18, 8}", "right"], ["8, 18, 18", "notYet"]],
    },
    {
      name: "Logic Formula structure grading",
      check: 'Logic("p").and("q")',
      problem: { id: "p11", text: { en: "Write the conjunction." }, answer: "p \\land q", show_as: "math" },
      grades: [["p \\land q", "right"], ["q \\land p", "right"], ["p and q", "right"], ["q and p", "right"], ["(p ∧ q)", "right"], ["p \\lor q", "notYet"]],
    },
    {
      name: "Relation.range() interop with SetOf",
      check: 'SetOf(1, 2, 3).minus(Relation([[1, 2]]).range())',
      problem: { id: "p12", text: { en: "Find the difference." }, answer: "\\{1, 3\\}", show_as: "math" },
      grades: [["{1, 3}", "right"], ["{3, 1}", "right"], ["{1, 2}", "notYet"]],
    },
    {
      name: "response = mixed accepts LaTeX mixed fractions",
      check: '5/8 + 1',
      problem: { id: "p13", text: { en: "Add." }, answer: "1 5/8", response: { kind: "mixed" } },
      grades: [["1 5/8", "right"], ["1⅝", "right"], ["1\\frac{5}{8}", "right"], ["1 \\frac{5}{8}", "right"], ["1\\dfrac{5}{8}", "right"], ["13/8", "mixed"], ["0\\frac{13}{8}", "mixed"]],
    },
  ];
  for (const c of cases) {
    const result = checked({ ...c.problem, check: c.check });
    assert.ok(result.ok, c.name + ": " + result.notes.join("; "));
    for (const [typed, expected] of c.grades) {
      assert.equal(K.gradeTyped(c.problem, typed, { result }), expected, c.name + " graded " + typed);
    }
  }
  // Non-polynomial rational quotient must still be rejected under response = expanded.
  const badExpanded = {
    id: "bad-exp",
    text: { en: "Simplify." },
    answer: "x + 1/x",
    show_as: "math",
    response: { kind: "expanded" },
    check: '(P("x^2") + P("1")) / P("x")',
  };
  assert.equal(checked(badExpanded).ok, false, "non-polynomial quotient must fail response = expanded");
});

// Student grading for elementary radical, rational-exponent and absolute-value identities.
// Checks exact proofs and original real domains across direct grading, JS and serialized DSL reports.
import {test} from "node:test";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {loadKitWasm, reportToKitResults} from "../../src/kit_check.mjs";
const K = createRequire(import.meta.url)("../core.js");
const wasm = await loadKitWasm();

// letters is what the problem says of its letters, as {x: "positive"}.
function key(checker, js, dsl, answer, letters) {
  const item = {
    id: "elem",
    text: {en: "Write an equivalent expression using 1, 2, 3, 4, 6, 12, 16, 18, 27, x and y."},
    answer,
    show_as: "math",
    check: checker === "js" ? "return " + js + ";" : dsl,
    ...(letters ? {letters} : {}),
  };
  const pack = {checker, langs: ["en"], problem: [item]};
  const [check] = checker === "js" ? K.checkPack(pack) : reportToKitResults(wasm.checkPackJson(pack));
  assert.ok(check.ok, checker + " " + JSON.stringify(check.notes));
  const result = JSON.parse(JSON.stringify(check));
  return text => K.gradeTyped(item, text, {language: "en", sourceLanguage: "en", result});
}

function direct(answer) {
  const item = {answer, show_as: "math"};
  return text => K.gradeTyped(item, text, {language: "en", sourceLanguage: "en", result: {ok: true}});
}

test("absolute value squares, scaling and sign identities keep exact values and domains", () => {
  const cases = [
    ["(|x|)^{2}", ["x^2", "x²", "|x|^2", "abs(x)^2", "|x^2|", "|-x^2|", "sqrt(x^4)"],
      ["|x|", "x", "-x^2", "x^2+0/x", "x^(1/2)*x^(3/2)", "(sqrt(x))^4", "|sqrt(x)|^2"]],
    ["x^2", ["|x|^2", "(|x|)^2", "abs(x)^2", "|x^2|", "|-x^2|", "\\sqrt{x^4}"],
      ["|x|", "x", "(sqrt(x))^4", "x^(1/2)*x^(3/2)", "x^(5/2)/x^(1/2)", "|x|^2+0/x"]],
    ["|x - 3|^2", ["(x-3)^2", "x^2-6x+9", "(3-x)^2", "abs(3-x)^2", "|3-x|^2"],
      ["x^2-9", "x^2+6x+9", "|x-3|", "(x-3)^2+0/(x-3)"]],
    ["|x|^3", ["x^2|x|", "|x^3|", "abs(x)^3", "sqrt(x^6)", "x^2*abs(x)"],
      ["x^3", "-x^3", "|x|^2", "x^2|x|+0/x"]],
    ["|-2x|", ["2|x|", "2abs(x)", "abs(-2x)", "|2x|", "|x|+|x|", "sqrt(4x^2)", "2|-x|", "2\\lvert x\\rvert"],
      ["-2|x|", "2x", "-2x", "|x|+2", "2|x|+0/x", "2|x|+0*sqrt(x)"]],
    ["2|x|", ["|-2x|", "abs(-2x)", "2abs(x)", "|2x|", "sqrt(4x^2)"],
      ["2x", "-2|x|", "2|y|", "2|x|+0/x"]],
    ["|-x - 2|", ["|x+2|", "abs(x+2)", "|2+x|", "abs(-x-2)"],
      ["x+2", "|x|+2", "-|x+2|", "|x-2|"]],
    ["|3x - 6|", ["3|x-2|", "3|2-x|", "|6-3x|", "3abs(x-2)"],
      ["3|x|-6", "3x-6", "-3|x-2|", "3|x+2|"]],
    ["|x^2 - 1|", ["|x-1||x+1|", "|1-x^2|", "abs(x-1)*abs(x+1)"],
      ["x^2-1", "1-x^2", "|x|^2-1", "|x-1|*|x+1|+0/x"]],
    ["|x^2 + 1|", ["x^2+1", "|-x^2-1|", "abs(x^2+1)"],
      ["x^2-1", "|x|^2-1", "x^2+1+0/x"]],
    ["|x/y|", ["|x|/|y|", "abs(x)/abs(y)", "|-x/y|"],
      ["x/y", "|x|/y", "|x|/|y|+0/x"]],
    ["|1/x|^2", ["1/x^2", "1/|x|^2", "x^(-2)"],
      ["1/x", "1/x^2+0/(x-1)"]],
    ["y = |-2x|", ["y = 2|x|", "y = 2abs(x)", "2|x| = y"],
      ["y = 2x", "y = -2|x|", "y = 2|x| + 0/x"]],
  ];
  for (const [answer, right, wrong] of cases) {
    const grade = direct(answer);
    for (const s of right) assert.equal(grade(s), "right", s + " = " + answer);
    for (const s of wrong) assert.equal(grade(s), "notYet", s + " != " + answer);
  }
});

test("even roots of even powers produce absolute value, never bare x", () => {
  const cases = [
    ["\\sqrt{x^{2}}", ["|x|", "abs(x)", "|-x|", "sqrt(x^2)", "(x^2)^(1/2)", "sqrt((-x)^2)", "\\sqrt[4]{x^4}", "abs(abs(x))"],
      ["x", "-x", "x^2", "(sqrt(x))^2", "|x|+0*sqrt(x)", "|x|+0/x", "|x|+x/10^40"]],
    ["|x|", ["\\sqrt{x^2}", "sqrt(x^2)", "√(x²)", "(x^2)^(1/2)", "abs(x)", "|-x|", "\\sqrt[4]{x^4}", "abs(abs(x))"],
      ["x", "-x", "(sqrt(x))^2", "sqrt(x^2)+0*sqrt(x)", "x^2/x"]],
    ["\\sqrt{(x - 1)^2}", ["|x-1|", "|1-x|", "abs(x-1)", "sqrt(x^2-2x+1)"],
      ["x-1", "1-x", "(sqrt(x-1))^2", "|x-1|+0*sqrt(x-1)"]],
    ["\\sqrt{x^2 - 6x + 9}", ["|x-3|", "|3-x|", "abs(x-3)", "sqrt((x-3)^2)"],
      ["x-3", "3-x", "|x|-3"]],
    ["\\sqrt{4x^2}", ["2|x|", "|-2x|", "2abs(x)", "|2x|"],
      ["2x", "-2x", "4|x|"]],
    ["\\sqrt{x^2 y^2}", ["|xy|", "|x||y|", "abs(x)*abs(y)", "|-xy|"],
      ["xy", "x|y|", "|x|y", "|xy|+0*sqrt(x)"]],
    ["\\sqrt[4]{x^2}", ["\\sqrt{|x|}", "sqrt(abs(x))", "|x|^(1/2)", "(x^2)^(1/4)"],
      ["\\sqrt{x}", "x^(1/2)", "|x|", "x"]],
    ["\\sqrt[6]{x^2}", ["\\sqrt[3]{|x|}", "|x|^(1/3)", "|\\sqrt[3]{x}|", "abs(cbrt(x))"],
      ["\\sqrt[3]{x}", "x^(1/3)", "|x|", "sqrt(|x|)"]],
  ];
  for (const [answer, right, wrong] of cases) {
    const grade = direct(answer);
    for (const s of right) assert.equal(grade(s), "right", s + " = " + answer);
    for (const s of wrong) assert.equal(grade(s), "notYet", s + " != " + answer);
  }
});

test("rational exponents and powers of odd roots preserve real domains", () => {
  const cases = [
    ["x^{\\frac{2}{3}}", ["\\sqrt[3]{x^2}", "(\\sqrt[3]{x})^2", "cbrt(x^2)", "cbrt(x)^2", "(x^(1/3))^2", "x^(2/3)", "(-x)^(2/3)"],
      ["x^(3/2)", "\\sqrt{x^3}", "(x^(1/6))^4", "x^(2/3)+0*sqrt(x)", "x^(2/3)+0/x", "x^(2/3)+x/10^40"]],
    ["(\\sqrt[3]{x})^{3}", ["x", "cbrt(x^3)", "(x^(1/3))^3", "x^(1/3)*x^(2/3)", "\\sqrt[3]{x^3}"],
      ["(sqrt(x))^2", "|x|", "sqrt(x^2)", "x^2/x", "x+0*sqrt(x)"]],
    ["x", ["(\\sqrt[3]{x})^3", "(x^(1/3))^3", "\\sqrt[3]{x^3}", "cbrt(x)^3", "x^(1/3)*x^(2/3)"],
      ["(\\sqrt{x})^2", "(x^(1/2))^2", "sqrt(x^2)", "|x|", "x^2/x", "x*x^0"]],
    ["\\sqrt[3]{16x^4}", ["2x\\sqrt[3]{2x}", "2x*cbrt(2x)", "2*cbrt(2)*x^(4/3)", "2x*(2x)^(1/3)"],
      ["2|x|\\sqrt[3]{2x}", "4x\\sqrt[3]{2x}", "2x\\sqrt[3]{2x}+0*sqrt(x)", "2x\\sqrt[3]{2x}+0/x"]],
    ["\\sqrt[3]{-x}", ["-\\sqrt[3]{x}", "-cbrt(x)", "-x^(1/3)"],
      ["\\sqrt[3]{x}", "|\\sqrt[3]{x}|", "-\\sqrt[3]{x}+0*sqrt(x)"]],
    ["\\frac{1}{3(\\sqrt[3]{x})^{2}}", ["\\frac{1}{3\\sqrt[3]{x^2}}", "1/(3*cbrt(x^2))", "1/(3*cbrt(x)^2)", "(1/3)x^(-2/3)", "1/(3x^(2/3))"],
      ["1/(3x^(2/3))+0*sqrt(x)", "1/(3x^(2/3))+0/(x-1)", "1/(3*sqrt(x^2))", "1/(3x^(3/2))"]],
    ["x^{\\frac{3}{2}}", ["x\\sqrt{x}", "x*sqrt(x)", "x√x", "\\sqrt{x^3}", "(\\sqrt{x})^3", "|x|\\sqrt{x}", "x^(3/2)", "x^{1.5}"],
      ["x^2", "x^(2/3)", "\\sqrt{x}", "-x^(3/2)", "(-x)^(3/2)", "x\\sqrt{x}+0/x", "x\\sqrt{x}+0*sqrt(x-1)"]],
    ["x\\sqrt{x}", ["x^(3/2)", "x^{3/2}", "x^{\\frac{3}{2}}", "\\sqrt{x^3}", "(sqrt(x))^3", "|x|sqrt(x)"],
      ["x^2", "x^(2/3)", "-x*sqrt(x)", "(-x)^(3/2)", "x*sqrt(x)+0/x"]],
    ["(x + 1)^{3/2}", ["(x+1)\\sqrt{x+1}", "\\sqrt{(x+1)^3}", "(\\sqrt{x+1})^3", "|x+1|\\sqrt{x+1}"],
      ["(x+1)^2", "x\\sqrt{x}+1", "(x+1)\\sqrt{x+1}+0/x", "(x+1)\\sqrt{x+1}+0*sqrt(x)"]],
    ["\\sqrt{12x^3}", ["2x\\sqrt{3x}", "2\\sqrt{3}x^{3/2}", "2|x|\\sqrt{3x}", "2*sqrt(3)*x*sqrt(x)"],
      ["2x\\sqrt{3}", "4x\\sqrt{3x}", "2x\\sqrt{3x}+0/x", "2x\\sqrt{-3x}"]],
    ["x^{-1/2}", ["1/\\sqrt{x}", "1/sqrt(x)", "\\sqrt{x}/x", "1/x^(1/2)"],
      ["1/x", "\\sqrt{x}", "1/sqrt(x)+0/(x-1)"]],
    ["x^{-3/2}", ["1/(x\\sqrt{x})", "1/\\sqrt{x^3}", "\\sqrt{x}/x^2"],
      ["1/(x\\sqrt{x})+0/(x-1)", "1/x^2", "x^(3/2)"]],
  ];
  for (const [answer, right, wrong] of cases) {
    const grade = direct(answer);
    for (const s of right) assert.equal(grade(s), "right", s + " = " + answer);
    for (const s of wrong) assert.equal(grade(s), "notYet", s + " != " + answer);
  }
});

test("like radical combinations and positive constant scaling prove exact equality", () => {
  const cases = [
    ["5\\sqrt{3x}", ["\\sqrt{12x}+\\sqrt{27x}", "sqrt(12x)+sqrt(27x)", "2sqrt(3x)+3sqrt(3x)", "sqrt(75x)", "5*sqrt(3)*sqrt(x)", "5*sqrt(3)*x^(1/2)"],
      ["sqrt(39x)", "5sqrt(3)*x", "8.6602540378*sqrt(x)", "5sqrt(3x)+0/x", "-5sqrt(3x)", "5sqrt(-3x)", "5sqrt(3x)+0/(x-1)"]],
    ["\\sqrt{12x} + \\sqrt{27x}", ["5\\sqrt{3x}", "5sqrt(3x)", "5√3√x", "sqrt(75x)", "2\\sqrt{3x}+3\\sqrt{3x}"],
      ["\\sqrt{39x}", "5\\sqrt{3}x", "5\\sqrt{3x}+0/x", "5\\sqrt{3x}+0*sqrt(x-1)"]],
    ["\\sqrt{4x + 4}", ["2\\sqrt{x+1}", "2(x+1)^(1/2)", "sqrt(x+1)+sqrt(x+1)"],
      ["2\\sqrt{x}+2", "\\sqrt{4x}+2", "2\\sqrt{x+1}+0/x"]],
    ["\\sqrt[3]{8x} + \\sqrt[3]{27x}", ["5\\sqrt[3]{x}", "5x^(1/3)", "5cbrt(x)"],
      ["\\sqrt[3]{35x}", "5\\sqrt[3]{x}+0*sqrt(x)", "5\\sqrt[3]{x}+0/x"]],
    ["\\frac{\\sqrt{2}}{2\\sqrt{x}}", ["2\\frac{1}{2\\sqrt{2x}}", "1/\\sqrt{2x}", "1/sqrt(2x)"],
      ["\\frac{\\sqrt{2}}{2x}", "1/sqrt(2x)+0/(x-1)", "sqrt(2x)"]],
    ["\\frac{3\\sqrt[6]{x} + 2}{6\\sqrt[3]{x^2}}", ["\\frac{1}{2\\sqrt{x}} + \\frac{1}{3(\\sqrt[3]{x})^2}", "1/(2sqrt(x)) + 1/(3cbrt(x^2))"],
      ["\\frac{1}{2\\sqrt{x}} + \\frac{1}{3\\sqrt{x}}", "\\frac{1}{2\\sqrt{x}} + \\frac{1}{3(\\sqrt[3]{x})^2} + 0/(x-1)"]],
  ];
  for (const [answer, right, wrong] of cases) {
    const grade = direct(answer);
    for (const s of right) assert.equal(grade(s), "right", s + " = " + answer);
    for (const s of wrong) assert.equal(grade(s), "notYet", s + " != " + answer);
  }
});

test("adversarial unsound simplifications and domain-changing rewrites are rejected", () => {
  const unsoundPairs = [
    ["\\sqrt{x^2}", "x"],
    ["x", "\\sqrt{x^2}"],
    ["\\frac{x}{\\sqrt{x}}", "\\sqrt{x}"],
    ["\\sqrt{x}", "\\frac{x}{\\sqrt{x}}"],
    ["(\\sqrt{x + 1})^2", "x + 1"],
    ["x + 1", "(\\sqrt{x + 1})^2"],
    ["(\\sqrt{x} + 1)(\\sqrt{x} - 1)", "x - 1"],
    ["x - 1", "(\\sqrt{x} + 1)(\\sqrt{x} - 1)"],
    ["\\sqrt{3x}\\sqrt{12x}", "6x"],
    ["6x", "\\sqrt{3x}\\sqrt{12x}"],
    ["\\frac{\\sqrt{x}}{\\sqrt{x + 1}}", "\\sqrt{\\frac{x}{x + 1}}"],
    ["\\sqrt{\\frac{x}{x + 1}}", "\\frac{\\sqrt{x}}{\\sqrt{x + 1}}"],
    ["\\sqrt{x}\\sqrt{y}", "\\sqrt{xy}"],
    ["\\sqrt{xy}", "\\sqrt{x}\\sqrt{y}"],
    ["\\sqrt{18x^5y^2}", "3x^2y\\sqrt{2x}"],
    ["\\sqrt{18x^5y^2}", "3x^2|y|\\sqrt{2x}"],
    ["x^{1/2}x^{3/2}", "x^2"],
    ["x^2", "x^{1/2}x^{3/2}"],
    ["\\frac{x^{5/2}}{x^{1/2}}", "x^2"],
    ["x^2", "\\frac{x^{5/2}}{x^{1/2}}"],
    ["(\\sqrt[6]{x})^2", "\\sqrt[3]{x}"],
    ["\\sqrt[3]{x}", "(\\sqrt[6]{x})^2"],
    ["\\frac{1}{\\sqrt{x} + 1}", "\\frac{\\sqrt{x} - 1}{x - 1}"],
    ["\\sqrt{x}", "\\sqrt{x}*x^0"],
    ["\\sqrt{x}", "\\sqrt{x}+1/0"],
    ["\\sqrt{x}", "\\sqrt{x}+(x+x)^99999999"],
    ["|x|", "|x|+(x/x)-1"],
    ["|x|", "|x| + 0*ln(x)"],
    ["\\sqrt{-x^3}", "x\\sqrt{-x}"],
  ];
  for (const [answer, student] of unsoundPairs) {
    assert.equal(direct(answer)(student), "notYet", student + " must not match " + answer);
  }
  // Sound negative-domain check: sqrt(-x^3) = (-x)sqrt(-x) = |x|sqrt(-x) on x <= 0.
  assert.equal(direct("\\sqrt{-x^3}")("-x\\sqrt{-x}"), "right");
  assert.equal(direct("\\sqrt{-x^3}")("|x|\\sqrt{-x}"), "right");
});

test("JS and serialized DSL reports grade radical and absolute-value answers consistently", () => {
  const dualCases = [
    [
      'abs(P("x")).pow(2)', 'abs(P("x")).pow(2)', "x^2", "(|x|)^{2}",
      ["x^2", "|x|^2", "abs(x)^2", "sqrt(x^4)"],
      ["|x|", "x", "(sqrt(x))^4", "x^2+0/x"],
    ],
    [
      'abs(P("x").mul(-2))', 'abs(P("x").mul(-2))', "2|x|", "|-2x|",
      ["2|x|", "2abs(x)", "|-2x|", "abs(-2x)", "|2x|", "sqrt(4x^2)"],
      ["2x", "-2|x|", "2|x|+0/x", "2|x|+0*sqrt(x)"],
    ],
    [
      'abs(P("x").neg().sub(2))', 'abs(P("x").neg().sub(2))', "|x + 2|", "|-x - 2|",
      ["|x+2|", "|-x-2|", "abs(x+2)", "|2+x|"],
      ["x+2", "|x|+2", "|x-2|"],
    ],
    [
      'abs(P("x").mul(3).sub(6))', 'abs(P("x").mul(3).sub(6))', "3|x - 2|", "|3x - 6|",
      ["3|x-2|", "3|2-x|", "|3x-6|", "|6-3x|", "3abs(x-2)"],
      ["3x-6", "3|x|-6", "-3|x-2|"],
    ],
    [
      'root(P("x").pow(2))', 'root(P("x").pow(2))', "|x|", "|x|",
      ["|x|", "abs(x)", "sqrt(x^2)", "|-x|", "(x^2)^(1/2)"],
      ["x", "-x", "(sqrt(x))^2", "|x|+0*sqrt(x)"],
    ],
    [
      'P("x").pow(F(2, 3))', 'P("x").pow(F(2, 3))', "\\sqrt[3]{x^2}", "x^{\\frac{2}{3}}",
      ["x^(2/3)", "\\sqrt[3]{x^2}", "(\\sqrt[3]{x})^2", "cbrt(x)^2", "(-x)^(2/3)"],
      ["x^(3/2)", "(x^(1/6))^4", "x^(2/3)+0*sqrt(x)", "x^(2/3)+0/x"],
    ],
    [
      'P("x").pow(F(3, 2))', 'P("x").pow(F(3, 2))', "x\\sqrt{x}", "x^{\\frac{3}{2}}",
      ["x^(3/2)", "x*sqrt(x)", "x√x", "\\sqrt{x^3}", "(sqrt(x))^3", "|x|sqrt(x)"],
      ["x^2", "x^(2/3)", "(-x)^(3/2)", "x*sqrt(x)+0/x"],
    ],
    [
      'P("x").pow(F(1, 3)).pow(3)', 'P("x").pow(F(1, 3)).pow(3)', "x", "(\\sqrt[3]{x})^{3}",
      ["x", "(cbrt(x))^3", "cbrt(x^3)", "(x^(1/3))^3", "x^(1/3)*x^(2/3)"],
      ["(sqrt(x))^2", "|x|", "sqrt(x^2)", "x^2/x"],
    ],
    [
      'root(P("x"), 3).derivative()', 'root(P("x"), 3).derivative()', "\\frac{1}{3\\sqrt[3]{x^2}}", "\\frac{1}{3(\\sqrt[3]{x})^{2}}",
      ["1/(3*cbrt(x^2))", "1/(3*cbrt(x)^2)", "(1/3)x^(-2/3)", "1/(3x^(2/3))"],
      ["1/(3x^(2/3))+0*sqrt(x)", "1/(3x^(2/3))+0/(x-1)", "1/(3*sqrt(x^2))"],
    ],
    [
      'root(P("x").mul(12)).add(root(P("x").mul(27)))', 'root(P("x").mul(12)).add(root(P("x").mul(27)))',
      "5\\sqrt{3x}", "5\\sqrt{3x}",
      ["5sqrt(3x)", "5√3√x", "sqrt(12x)+sqrt(27x)", "sqrt(75x)", "5*sqrt(3)*x^(1/2)"],
      ["sqrt(39x)", "5sqrt(3)*x", "5sqrt(3x)+0/x", "-5sqrt(3x)"],
    ],
    [
      'root(P("x").pow(3).mul(12))', 'root(P("x").pow(3).mul(12))', "2x\\sqrt{3x}", "2x\\sqrt{3x}",
      ["2x*sqrt(3x)", "2sqrt(3)*x^(3/2)", "sqrt(12x^3)", "2|x|sqrt(3x)"],
      ["2x*sqrt(3)", "4x*sqrt(3x)", "2x*sqrt(3x)+0/x"],
    ],
    [
      'root(P("x").pow(4).mul(16), 3)', 'root(P("x").pow(4).mul(16), 3)', "2x\\sqrt[3]{2x}", "2x\\sqrt[3]{2x}",
      ["2x*cbrt(2x)", "cbrt(16x^4)", "2*cbrt(2)*x^(4/3)"],
      ["2|x|*cbrt(2x)", "4x*cbrt(2x)", "2x*cbrt(2x)+0*sqrt(x)"],
    ],
  ];
  for (const [js, dsl, jsAns, dslAns, right, wrong] of dualCases) {
    for (const [checker, code, answer] of [["js", js, jsAns], ["dsl", dsl, dslAns]]) {
      const grade = key(checker, code, code, answer);
      for (const s of right) assert.equal(grade(s), "right", checker + ": " + s + " = " + answer);
      for (const s of wrong) assert.equal(grade(s), "notYet", checker + ": " + s + " != " + answer);
    }
  }
});

test("letters the pack says are above zero are graded as a book that says so grades them, in JS and WASM", () => {
  const X = {x: "positive"}, BOTH = {x: "positive", y: "positive"};
  const cases = [
    [X, 'root(P("x").pow(2))', "x",
      ["x", "|x|", "sqrt(x^2)", "(x^2)^(1/2)", "x^2/x"],
      ["-x", "x^2", "|x|+1"]],
    [BOTH, 'root(P("x").pow(5).mul(P("y").pow(2)).mul(18))', "3x^2y\\sqrt{2x}",
      ["3x^2y\\sqrt{2x}", "sqrt(18x^5y^2)", "3x^2|y|sqrt(2x)", "3|x^2y|sqrt(2x)"],
      ["3x^2y\\sqrt{x}", "-3x^2y\\sqrt{2x}", "3xy\\sqrt{2x}"]],
    [BOTH, 'ln(P("x").pow(2).mul(P("y")))', "2\\ln x + \\ln y",
      ["2\\ln x + \\ln y", "\\ln(x^2y)", "\\ln x^2 + \\ln y", "2\\ln|x| + \\ln y"],
      ["2\\ln x", "\\ln(2xy)", "\\ln x + \\ln y"]],
  ];
  for (const [letters, code, answer, right, wrong] of cases) {
    for (const checker of ["js", "dsl"]) {
      const grade = key(checker, code, code, answer, letters);
      for (const s of right) assert.equal(grade(s), "right", checker + ": " + s + " = " + answer);
      for (const s of wrong) assert.equal(grade(s), "notYet", checker + ": " + s + " != " + answer);
    }
  }
  // The grader takes off + C and asks itself again: the letters hold there too.
  const family = key("js", 'F(1).div(P("x")).integral()', "", "\\ln x + C", X);
  for (const s of ["ln x + C", "ln|x| + C", "ln(x)+C"]) assert.equal(family(s), "right", s);
  // Without the letters said, the same answer is refused where a letter may be below zero.
  const strict = key("js", 'root(P("x").pow(2))', "", "|x|");
  assert.equal(strict("x"), "notYet");
  assert.equal(strict("|x|"), "right");
});

test("constant-base variable-exponent identities keep exact values and domains", () => {
  const cases = [
    ["2^{n + 3}", ["8*2^n", "8(2)^n", "2^3*2^n", "16*2^(n-1)", "2^(n+3)"],
      ["8*2^(n+1)", "4*2^n", "2^(3n)", "8*2^n+0/n", "8*2^n+0*sqrt(n)"]],
    ["8 \\cdot 2^{n}", ["2^(n+3)", "16*2^(n-1)", "2^3*2^n"],
      ["2^(3n)", "16^n", "2^(n+3)+0/n"]],
    ["4^{n}", ["2^(2n)", "(2^n)^2", "2^n*2^n", "4^n"],
      ["2^(n+2)", "2^(n^2)", "2^(2n)+0/n"]],
    ["6^{n}", ["2^n*3^n", "(2*3)^n", "6^n"],
      ["2^n+3^n", "5^n", "2^n*3^n+0/n"]],
    ["\\left(\\frac{1}{2}\\right)^{n}", ["1/2^n", "2^(-n)", "(0.5)^n"],
      ["-2^n", "1/2^(n+1)", "2^(-n)+0/n"]],
    ["-16\\left(-\\frac{1}{2}\\right)^{n}", ["8(-1/2)^(n-1)", "8*(-1/2)^(n-1)", "-16*(-1/2)^n", "32(-1/2)^(n+1)"],
      ["-8(-1/2)^(n-1)", "16(-1/2)^n", "8(1/2)^(n-1)", "8(-1/2)^(n-1)+0/n"]],
    ["8\\left(-\\frac{1}{2}\\right)^{n - 1}", ["-16(-1/2)^n", "32(-1/2)^(n+1)", "8*(-1/2)^(n-1)"],
      ["16(-1/2)^n", "-8(-1/2)^n", "8(-1/2)^(n-1)+0/n"]],
  ];
  for (const [answer, right, wrong] of cases) {
    const grade = direct(answer);
    for (const s of right) assert.equal(grade(s), "right", s + " = " + answer);
    for (const s of wrong) assert.equal(grade(s), "notYet", s + " != " + answer);
  }
  // Non-integer shifts on negative bases must not split across real numbers, and huge exponents fail safely.
  assert.equal(direct("(-2)^{n + 1/2}")("\\sqrt{2}(-2)^n"), "notYet");
  assert.equal(direct("(-2)^{n}")("2^{n}"), "notYet");
  assert.equal(direct("2^{n + 3}")("2^(n+999999)"), "notYet");
  assert.equal(direct("2^{n}")("9999999999999^n"), "notYet");
});

test("variable-base variable-exponent identities preserve positivity domains across JS and WASM", () => {
  for (const checker of ["js", "dsl"]) {
    const grade = key(
      checker,
      'pow(P("x"), P("x")).derivative()',
      'pow(P("x"), P("x")).derivative()',
      "x^x(\\ln x + 1)",
    );
    for (const s of ["x^x(\\ln x + 1)", "(1 + ln(x))*x^x", "e^{x\\ln x}(1 + \\ln x)", "(ln(x) + 1)e^(x*ln(x))"]) {
      assert.equal(grade(s), "right", checker + ": " + s);
    }
    for (const s of ["x^x(\\ln x + 1) + 0/(x-1)", "x^x\\ln x", "x^{x-1}"]) {
      assert.equal(grade(s), "notYet", checker + ": " + s);
    }
  }
  assert.equal(direct("(x + 1)^{x}")("e^{x\\ln(x+1)}"), "right");
  assert.equal(direct("x^{2x}")("(x^2)^x"), "notYet");
});

test("logs an antiderivative or an area brings in are graded in all their writings, with bars where a letter may be below zero, in JS and WASM", () => {
  const cases = [
    ['P(1).div(P("x")).integral()', 'let x=P("x"); (1/x).integral()', "\\ln|x| + C",
      ["\\ln|x| + C", "\\ln|2x| + C", "\\ln|x| + \\ln 2 + C", "\\frac{1}{2}\\ln(x^2) + C", "C + \\ln|-x|"],
      ["\\ln x + C", "\\ln(-x) + C", "\\ln|x|", "\\frac{1}{x} + C"]],
    ['tan(P("x")).integral()', 'let x=P("x"); tan(x).integral()', "-\\ln|\\cos x| + C",
      ["-\\ln|\\cos x| + C", "\\ln|\\sec x| + C", "C - \\ln|\\cos x|"],
      ["-\\ln(\\cos x) + C", "\\ln(\\sec x) + C", "\\ln|\\cos x| + C"]],
    // An area takes the antiderivative with its bars: cos 2 and cos 3 are below zero.
    ['tan(P("x")).integral(2, 3)', 'let x=P("x"); tan(x).integral(2, 3)', "\\ln|\\cos 2| - \\ln|\\cos 3|",
      ["\\ln|\\cos 2| - \\ln|\\cos 3|", "-\\ln|\\cos 3| + \\ln|\\cos 2|", "\\ln\\left|\\frac{\\cos 2}{\\cos 3}\\right|", "\\ln(-\\cos 2) - \\ln(-\\cos 3)"],
      ["\\ln(\\cos 2) - \\ln(\\cos 3)", "\\ln|\\cos 3| - \\ln|\\cos 2|", "-0.867"]],
    ['tan(P("x")).integral(0, 1)', 'let x=P("x"); tan(x).integral(0, 1)', "-\\ln|\\cos 1|",
      ["-\\ln|\\cos 1|", "-\\ln(\\cos 1)", "\\ln|\\sec 1|", "\\ln\\frac{1}{\\cos 1}"],
      ["\\ln|\\cos 1|", "\\ln(\\cos 1)"]],
    ['P(1).div(P("x")).integral(-3, -1)', 'let x=P("x"); (1/x).integral(-3, -1)', "-\\ln 3",
      ["-\\ln 3", "\\ln\\frac{1}{3}", "\\ln 1 - \\ln 3"],
      ["\\ln 3", "0"]],
  ];
  for (const [js, dsl, answer, right, wrong] of cases) {
    for (const checker of ["js", "dsl"]) {
      const grade = key(checker, js, dsl, answer);
      for (const s of right) assert.equal(grade(s), "right", checker + ": " + s + " = " + answer);
      for (const s of wrong) assert.equal(grade(s), "notYet", checker + ": " + s + " != " + answer);
    }
  }
});

test("a number such as π beside the letters under a root or in a log comes out of it as a whole number does", () => {
  const cases = [
    ["\\sqrt{\\pi x}", ["\\sqrt{\\pi}\\sqrt{x}", "sqrt(pi)*sqrt(x)", "\\sqrt{x\\pi}"], ["\\sqrt{\\pi}x", "\\pi\\sqrt{x}", "\\sqrt{\\pi}\\sqrt{-x}"]],
    ["\\sqrt{\\pi}\\sqrt{x}", ["\\sqrt{\\pi x}"], ["\\sqrt{\\pi}|x|"]],
    ["\\sqrt{-\\pi x}", ["\\sqrt{\\pi}\\sqrt{-x}"], ["\\sqrt{\\pi}\\sqrt{x}"]],
    ["\\sqrt[3]{-\\pi x}", ["-\\sqrt[3]{\\pi}\\sqrt[3]{x}"], ["\\sqrt[3]{\\pi}\\sqrt[3]{x}"]],
    ["\\sqrt{\\pi(x+1)}", ["\\sqrt{\\pi}\\sqrt{x+1}"], ["\\sqrt{x+1}"]],
    // So do logs: ln(πx) is ln π + ln x, as ln(2x) is ln 2 + ln x.
    ["\\ln(\\pi x)", ["\\ln\\pi + \\ln x"], ["\\ln x"]],
    ["\\ln\\pi + \\ln(x+1)", ["\\ln(\\pi(x+1))"], ["\\ln(x+1)"]],
    ["\\ln(\\sqrt{2}x)", ["\\frac{1}{2}\\ln 2 + \\ln x"], ["\\ln 2 + \\ln x"]],
    // A root of a number over letters is the root of the number over the root of the letters.
    ["\\sqrt{\\frac{1}{x}}", ["\\frac{1}{\\sqrt{x}}"], ["\\frac{1}{x}"]],
    ["\\sqrt{\\frac{2}{x}}", ["\\frac{\\sqrt{2}}{\\sqrt{x}}", "\\frac{\\sqrt{2x}}{x}"], ["\\frac{\\sqrt{2}}{\\sqrt{-x}}"]],
    ["\\sqrt{\\frac{\\pi}{x}}", ["\\frac{\\sqrt{\\pi}}{\\sqrt{x}}"], ["\\frac{\\pi}{\\sqrt{x}}"]],
    ["\\sqrt{\\frac{-2}{x}}", ["\\frac{\\sqrt{2}}{\\sqrt{-x}}"], ["\\frac{\\sqrt{2}}{\\sqrt{x}}"]],
    ["\\sqrt{\\frac{1}{x^2}}", ["\\frac{1}{|x|}"], ["\\frac{1}{x}"]],
  ];
  for (const [answer, right, wrong] of cases) {
    const grade = direct(answer);
    for (const s of right) assert.equal(grade(s), "right", s + " = " + answer);
    for (const s of wrong) assert.equal(grade(s), "notYet", s + " != " + answer);
  }
});

// What checker = "dsl" once refused, each written as a problem twice, with a JS check and with a DSL check: both
// engines check it, and they agree on whether it passes, needs a look or fails, and on what they say of it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { loadMathEngineWasm, reportToKitResults } from "../../src/math_engine.mjs";
const require = createRequire(import.meta.url);
const K = require("../core.js");

const LINE = { line: [-5, 5], labels: "all" };
const PLANE = { plane: [[-5, 5], [-5, 5]] };
const H = (en) => ({ en: [en, "Think.", "Check."] });

// [name, problem fields shared, js fields, dsl fields]
const FIXTURES = [
  ["varies ok", { text: "Name a fraction between 1/3 and 1/2.", answer: "2/5", varies: true, wrong: ["1/2", "1/4"] },
    { check: "return answer.gt(F(1, 3)) && answer.lt(F(1, 2));" }, { check: "answer > 1/3 && answer < 1/2" }],
  ["varies takes a wrong one", { text: "Name a fraction between 1/3 and 1/2.", answer: "2/5", varies: true, wrong: ["3/7"] },
    { check: "return answer.gt(F(1, 3)) && answer.lt(F(1, 2));" }, { check: "answer > 1/3 && answer < 1/2" }],
  ["varies refuses its own", { text: "Name a fraction between 1/3 and 1/2.", answer: "3/5", varies: true, wrong: ["1/4"] },
    { check: "return answer.gt(F(1, 3)) && answer.lt(F(1, 2));" }, { check: "answer > 1/3 && answer < 1/2" }],
  ["varies with no wrong list", { text: "Name a fraction between 1/3 and 1/2.", answer: "2/5", varies: true },
    { check: "return answer.gt(F(1, 3)) && answer.lt(F(1, 2));" }, { check: "answer > 1/3 && answer < 1/2" }],
  ["varies with fits", { text: "Write 3/4 another way.", given: { a: 3, b: 4 }, answer: "6/8", varies: true, wrong: ["3/5"] },
    { check: "return fits(F(given.a).div(given.b));" }, { check: "fits(given.a / given.b)" }],
  ["varies trap taken", { text: "Name a fraction between 1/3 and 1/2.", given: { a: 1, b: 3 }, answer: "2/5", varies: true, wrong: ["1/4"] },
    { check: "return answer.gt(F(1, 3)) && answer.lt(F(1, 2));", trap: "return F(given.a).div(given.b).add(F(1, 12));" },
    { check: "answer > 1/3 && answer < 1/2", trap: "given.a / given.b + 1/12" }],
  ["rounded to another place", { text: "Round 38 to the nearest hundred.", given: { n: 38 }, answer: "40" },
    { check: "return rounded(F(given.n), 10);" }, { check: "rounded(given.n, 10)" }],
  ["rounded to the place named", { text: "Round 38 to the nearest ten.", given: { n: 38 }, answer: "40" },
    { check: "return rounded(F(given.n), 10);" }, { check: "rounded(given.n, 10)" }],
  ["nearest of two choices", { text: "Which ten is 3 nearest: 0 or 10?", given: { n: 3 }, answer: "0" },
    { check: "return rounded(F(given.n), 10);" }, { check: "rounded(given.n, 10)" }],
  ["within ok", { text: "A circle has radius 1 m. About how far is it around half of it?", given: { r: 1 }, answer: "3.14", within: "0.01" },
    { check: "return PI.mul(given.r);" }, { check: "PI * given.r" }],
  ["within off", { text: "A circle has radius 1 m. About how far is it around half of it?", given: { r: 1 }, answer: "3.2", within: "0.01" },
    { check: "return PI.mul(given.r);" }, { check: "PI * given.r" }],
  ["within list", { text: "Give 1/3 and 2/3 to two places.", given: { n: 3 }, answer: "0.33, 0.67", within: "0.005" },
    { check: "return [F(1).div(given.n), F(2).div(given.n)];" }, { check: "[1 / given.n, 2 / given.n]" }],
  ["within bad", { text: "Give 1/3.", given: { n: 3 }, answer: "0.33", within: "-1" },
    { check: "return F(1).div(given.n);" }, { check: "1 / given.n" }],
  ["choices ok", { text: "What is 31 + 31?", given: { a: 31 }, answer: "62", choices: ["60", "62", "64"] },
    { check: "return F(given.a).mul(2);" }, { check: "given.a * 2" }],
  ["choices twice", { text: "What is 31 + 31?", given: { a: 31 }, answer: "62", choices: ["62", "60", "62"] },
    { check: "return F(given.a).mul(2);" }, { check: "given.a * 2" }],
  ["choices per language", { text: { en: "What is 31 + 31?", es: "¿Cuánto es 31 + 31?" }, given: { a: 31 }, answer: "62", choices: { en: ["60", "62"], es: ["62", "60"] } },
    { check: "return F(given.a).mul(2);" }, { check: "given.a * 2" }],
  ["proof ssa", { text: "Prove the triangles congruent.", prove: "△ABC ≅ △DEF", proof: [["AB = DE", "Given"], ["BC = EF", "Given"], ["∠C = ∠F", "Given"], ["△ABC ≅ △DEF", "SSA"]] }, {}, {}],
  ["proof cpctc wrong", { text: "Prove AB = DF.", prove: "AB = DF", proof: [["AB = DE", "Given"], ["BC = EF", "Given"], ["AC = DF", "Given"], ["△ABC ≅ △DEF", "SSS"], ["AB = DF", "CPCTC"]] }, {}, {}],
  ["proof ok", { text: "Prove ∠1 ≅ ∠3.", prove: "∠1 ≅ ∠3", proof: [["m∠1 + m∠2 = 180", "Linear pair"], ["m∠2 + m∠3 = 180", "Linear pair"], ["m∠1 + m∠2 = m∠2 + m∠3", "Substitution"], ["m∠1 = m∠3", "Subtraction property of equality"]] }, {}, {}],
  ["proof words", { text: "Prove it.", prove: "lines are parallel", proof: [["AB = 3", "Given"], ["lines are parallel", "Corresponding angles"]] }, {}, {}],
  ["open keeps nothing", { text: "Draw 3 + 4 dots and explain.", open: true, given: { a: 3, b: 4 }, look_for: { en: ["Dots drawn."] } },
    { check: "return given.a + given.b;" }, { check: "given.a + given.b" }],
  ["open keeps", { text: "Draw 3 + 4 dots and explain.", open: true, given: { a: 3, b: 4 }, look_for: { en: ["{kept.dots} dots in all."] } },
    { check: 'keep("dots", F(given.a).add(given.b)); return 0;' }, { check: 'keep("dots", given.a + given.b)' }],
  ["open look_for typed", { text: "Draw 3 + 4 dots and explain.", open: true, given: { a: 3, b: 4 }, look_for: { en: ["8 dots in all."] } }, {}, {}],
  ["open no check", { text: "Explain why a square is a rectangle.", open: true, look_for: { en: ["Four right angles."] } }, {}, {}],
  ["parts ok", { text: "A box is 3 by 4 by 5.", given: { l: 3, w: 4, h: 5 },
    part: [{ text: { en: "Find the base area." }, answer: "12" }, { text: { en: "Find the volume." }, answer: "60" }] },
    { part: [{ check: "return F(given.l).mul(given.w);" }, { check: "return F(given.l).mul(given.w).mul(given.h);" }] },
    { part: [{ check: "given.l * given.w" }, { check: "given.l * given.w * given.h" }] }],
  ["parts wrong", { text: "A box is 3 by 4 by 5.", given: { l: 3, w: 4, h: 5 },
    part: [{ text: { en: "Find the base area." }, answer: "12" }, { text: { en: "Find the volume." }, answer: "61" }] },
    { part: [{ check: "return F(given.l).mul(given.w);" }, { check: "return F(given.l).mul(given.w).mul(given.h);" }] },
    { part: [{ check: "given.l * given.w" }, { check: "given.l * given.w * given.h" }] }],
  ["parts unread given", { text: "A box is 3 by 4 by 5, and 9 more.", given: { l: 3, w: 4, h: 5, extra: 9 },
    part: [{ text: { en: "Find the base area." }, answer: "12" }, { text: { en: "Find the volume." }, answer: "60" }] },
    { part: [{ check: "return F(given.l).mul(given.w);" }, { check: "return F(given.l).mul(given.w).mul(given.h);" }] },
    { part: [{ check: "given.l * given.w" }, { check: "given.l * given.w * given.h" }] }],
  ["parts keep twice", { text: "A box is 3 by 4 by 5.", given: { l: 3, w: 4, h: 5 },
    part: [{ text: { en: "Find the base area." }, answer: "12" }, { text: { en: "Find the volume." }, answer: "60" }] },
    { part: [{ check: 'keep("a", F(given.l)); return F(given.l).mul(given.w);' }, { check: 'keep("a", F(given.w)); return F(given.l).mul(given.w).mul(given.h);' }] },
    { part: [{ check: 'keep("a", given.l)\ngiven.l * given.w' }, { check: 'keep("a", given.w)\ngiven.l * given.w * given.h' }] }],
  ["parts open part", { text: "A box is 3 by 4 by 5.", given: { l: 3, w: 4, h: 5 },
    part: [{ text: { en: "Find the base area." }, answer: "12" }, { text: { en: "Explain how you know." }, open: true, look_for: { en: ["Uses 12."] } }] },
    { part: [{ check: "return F(given.l).mul(given.w);" }, {}] },
    { part: [{ check: "given.l * given.w" }, {}] }],
  ["key ray wrong", { text: "Solve \\(2x > 6\\) and graph it.", answer: "x > 3", show_as: "math", figure: LINE, key_figure: { ...LINE, shade: [[3, "left", "closed"]] } },
    { check: 'return P("x").mul(2).where(">", 6);' }, { check: 'solve_ineq(2, -6, ">")' }],
  ["key ray ok", { text: "Solve \\(2x > 6\\) and graph it.", answer: "x > 3", show_as: "math", figure: LINE, key_figure: { ...LINE, shade: [[3, "right", "open"]] } },
    { check: 'return P("x").mul(2).where(">", 6);' }, { check: 'solve_ineq(2, -6, ">")' }],
  ["key point wrong", { text: "Where do \\(y = x + 2\\) and \\(y = 3x\\) meet?", answer: "(1, 3)", show_as: "math", figure: PLANE, key_figure: { ...PLANE, points: [[2, 5, "{}"]] } },
    { check: "var x = F(2).div(3 - 1); return Point(x, x.mul(3));" }, { check: "let x = 2 / (3 - 1)\nPoint(x, x * 3)" }],
  ["key point ok", { text: "Where do \\(y = x + 2\\) and \\(y = 3x\\) meet?", answer: "(1, 3)", show_as: "math", figure: PLANE, key_figure: { ...PLANE, points: [[1, 3, "{}"]], lines: [[0, 2, 1, 3], [0, 0, 1, 2]] } },
    { check: "var x = F(2).div(3 - 1); return Point(x, x.mul(3));" }, { check: "let x = 2 / (3 - 1)\nPoint(x, x * 3)" }],
  ["key typed number", { text: "What is 3 + 4?", given: { a: 3, b: 4 }, answer: "7", figure: { number_bond: ["", 3, 4] }, key_figure: { number_bond: [8, 3, 4] } },
    { check: "return F(given.a).add(given.b);" }, { check: "given.a + given.b" }],
  ["open key typed", { text: "Draw 3 + 4 dots and explain.", open: true, given: { a: 3, b: 4 }, figure: { number_bond: ["", 3, 4] }, key_figure: { number_bond: [8, 3, 4] }, look_for: { en: ["Dots drawn."] } }, {}, {}],
];

function problemOf(shared, own) {
  const p = { id: "p1", level: "practice", ...structuredClone(shared) };
  if (typeof p.text === "string") p.text = { en: p.text };
  if (p.part) p.part = p.part.map((part, i) => ({ ...part, ...((own.part || [])[i] || {}) }));
  for (const [k, v] of Object.entries(own)) if (k !== "part") p[k] = v;
  return p;
}
function said(r) { return r ? (!r.ok ? "FAIL " + (r.notes || []).join(" | ") : (r.doubts || []).length ? "look " + r.doubts.join(" | ") : "ok") : "(none)"; }

// Messages the two engines word apart on purpose: the DSL's own code in what they suggest, and its value shown in
// its own way.
function alike(text) {
  return text
    .replace(/return answer\.gt\(F\(1, 3\)\) && answer\.lt\(F\(1, 2\)\);/g, "answer > 1/3 && answer < 1/2.")
    .replace(/the check says so on a line of its own:/g, "the check says so:")
    .replace(/\\pi/g, "π");
}

test("what checker = \"dsl\" once refused is checked as the page engine checks it", async () => {
  const wasm = await loadMathEngineWasm();
  for (const [name, shared, js, dsl] of FIXTURES) {
    const langs = typeof shared.text === "object" && !Array.isArray(shared.text) ? Object.keys(shared.text) : ["en"];
    const jsPack = { langs, problem: [problemOf(shared, js)] };
    const dslPack = { checker: "dsl", langs, problem: [problemOf(shared, dsl)] };
    const jr = K.checkPack(structuredClone(jsPack));
    const results = reportToKitResults(wasm.checkPackJson(JSON.stringify(dslPack)));
    const dr = K.withDrawn(results, K.drawnChecks(structuredClone(dslPack), results));
    const ids = [...new Set([...jr, ...dr].map((r) => r.id))];
    for (const id of ids) {
      const a = said(jr.find((r) => r.id === id)), b = said(dr.find((r) => r.id === id));
      assert.equal(alike(b), alike(a), `${name}, ${id}`);
    }
  }
});

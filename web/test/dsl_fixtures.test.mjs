// What checker = "dsl" once refused, each written as a problem with a check in the math engine's language. The engine
// checks it, the page adds what it checks in the key's picture, and each is held to whether it passes, needs a look or
// fails, and to what is said of it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkDrawn } from "./helpers.mjs";

const LINE = { line: [-5, 5], labels: "all" };
const PLANE = { plane: [[-5, 5], [-5, 5]] };

// [name, problem fields, fields of the check, what is said: one string for problem p1, or one for each part]
const FIXTURES = [
  ["varies ok", { text: "Name a fraction between 1/3 and 1/2.", answer: "2/5", varies: true, wrong: ["1/2", "1/4"] },
    { check: "answer > 1/3 && answer < 1/2" },
    "ok"],
  ["varies takes a wrong one", { text: "Name a fraction between 1/3 and 1/2.", answer: "2/5", varies: true, wrong: ["3/7"] },
    { check: "answer > 1/3 && answer < 1/2" },
    "FAIL check takes 3/7, which the pack lists as wrong. It has to refuse every answer that is not right."],
  ["varies refuses its own", { text: "Name a fraction between 1/3 and 1/2.", answer: "3/5", varies: true, wrong: ["1/4"] },
    { check: "answer > 1/3 && answer < 1/2" },
    "FAIL The pack states 3/5 as a right answer, and check refuses it."],
  ["varies with no wrong list", { text: "Name a fraction between 1/3 and 1/2.", answer: "2/5", varies: true },
    { check: "answer > 1/3 && answer < 1/2" },
    "FAIL Where answers vary (varies = true) the pack lists answers that are wrong, as wrong = [\"1/2\", \"1/4\"], and each check has to refuse them: that shows it tells a right answer from a wrong one."],
  ["varies with fits", { text: "Write 3/4 another way.", given: { a: 3, b: 4 }, answer: "6/8", varies: true, wrong: ["3/5"] },
    { check: "fits(given.a / given.b)" },
    "ok"],
  ["varies trap taken", { text: "Name a fraction between 1/3 and 1/2.", given: { a: 1, b: 3 }, answer: "2/5", varies: true, wrong: ["1/4"] },
    { check: "answer > 1/3 && answer < 1/2", trap: "given.a / given.b + 1/12" },
    "FAIL The trap gives 5/12, and check takes that as a right answer, so this problem cannot show the gap."],
  ["rounded to another place", { text: "Round 38 to the nearest hundred.", given: { n: 38 }, answer: "40" },
    { check: "rounded(given.n, 10)" },
    "look The problem asks to round to 100, and check rounds to 10. Round to the place the problem names: rounded(value, 100)."],
  ["rounded to the place named", { text: "Round 38 to the nearest ten.", given: { n: 38 }, answer: "40" },
    { check: "rounded(given.n, 10)" },
    "ok"],
  ["nearest of two choices", { text: "Which ten is 3 nearest: 0 or 10?", given: { n: 3 }, answer: "0" },
    { check: "rounded(given.n, 10)" },
    "ok"],
  ["within ok", { text: "A circle has radius 1 m. About how far is it around half of it?", given: { r: 1 }, answer: "3.14", within: "0.01" },
    { check: "PI * given.r" },
    "ok"],
  ["within off", { text: "A circle has radius 1 m. About how far is it around half of it?", given: { r: 1 }, answer: "3.2", within: "0.01" },
    { check: "PI * given.r" },
    "FAIL The pack states about 3.2, and takes 3.19 to 3.21, but check gives \\pi. State what check works out, rounded as the problem asks, or take answers further off with within."],
  ["within list", { text: "Give 1/3 and 2/3 to two places.", given: { n: 3 }, answer: "0.33, 0.67", within: "0.005" },
    { check: "[1 / given.n, 2 / given.n]" },
    "ok"],
  ["within bad", { text: "Give 1/3.", given: { n: 3 }, answer: "0.33", within: "-1" },
    { check: "1 / given.n" },
    "FAIL within is how far from the stated answer an answer may be, a number above 0: within = \"0.5\", or one for each number of a list, within = [\"0.5\", \"5\"]."],
  ["choices ok", { text: "What is 31 + 31?", given: { a: 31 }, answer: "62", choices: ["60", "62", "64"] },
    { check: "given.a * 2" },
    "ok"],
  ["choices twice", { text: "What is 31 + 31?", given: { a: 31 }, answer: "62", choices: ["62", "60", "62"] },
    { check: "given.a * 2" },
    "FAIL Choices A (62) and C (62) are both the answer, 62, so a student who circles either is right. Change one of them."],
  ["choices per language", { text: { en: "What is 31 + 31?", es: "¿Cuánto es 31 + 31?" }, given: { a: 31 }, answer: "62", choices: { en: ["60", "62"], es: ["62", "60"] } },
    { check: "given.a * 2" },
    "ok"],
  ["proof ssa", { text: "Prove the triangles congruent.", prove: "△ABC ≅ △DEF", proof: [["AB = DE", "Given"], ["BC = EF", "Given"], ["∠C = ∠F", "Given"], ["△ABC ≅ △DEF", "SSA"]] }, {},
    "FAIL Line 4 of the proof, △ABC ≅ △DEF (SSA), does not follow: two sides and an angle not between them do not make two triangles congruent."],
  ["proof cpctc wrong", { text: "Prove AB = DF.", prove: "AB = DF", proof: [["AB = DE", "Given"], ["BC = EF", "Given"], ["AC = DF", "Given"], ["△ABC ≅ △DEF", "SSS"], ["AB = DF", "CPCTC"]] }, {},
    "FAIL Line 5 of the proof, AB = DF (CPCTC), is not a pair of parts that correspond in two triangles the proof has shown congruent."],
  ["proof ok", { text: "∠1 and ∠2 form a linear pair, and ∠2 and ∠3 form a linear pair. Prove ∠1 ≅ ∠3.", prove: "∠1 ≅ ∠3", proof: [["m∠1 + m∠2 = 180", "Linear pair"], ["m∠2 + m∠3 = 180", "Linear pair"], ["m∠1 + m∠2 = m∠2 + m∠3", "Substitution"], ["m∠1 = m∠3", "Subtraction property of equality"]] }, {},
    "ok"],
  ["proof figureless linear pair", { text: "Prove ∠1 ≅ ∠3.", prove: "∠1 ≅ ∠3", proof: [["m∠1 + m∠2 = 180", "Linear pair"], ["m∠2 + m∠3 = 180", "Linear pair"], ["m∠1 + m∠2 = m∠2 + m∠3", "Substitution"], ["m∠1 = m∠3", "Subtraction property of equality"]] }, {},
    "look Lines 1, 2 of the proof rely on a figure fact the kit cannot verify from the figure geometry, so they are not checked against the drawing. Read them."],
  ["proof words", { text: "Given AB = 3. Prove it.", prove: "lines are parallel", proof: [["AB = 3", "Given"], ["lines are parallel", "Corresponding angles"]] }, {},
    "look Line 2 of the proof is a statement the kit does not read, an equation or two triangles, so it is not checked. Read it."],
  ["proof unstated given", { text: "Prove it.", prove: "lines are parallel", proof: [["AB = 3", "Given"], ["lines are parallel", "Corresponding angles"]] }, {},
    "look Line 2 of the proof is a statement the kit does not read, an equation or two triangles, so it is not checked. Read it. | Line 1 of the proof states a Given premise not found in the problem text or figure markings, so it is not verified. Read it."],
  ["open keeps nothing", { text: "Draw 3 + 4 dots and explain.", open: true, given: { a: 3, b: 4 }, look_for: { en: ["Dots drawn."] } },
    { check: "given.a + given.b" },
    "FAIL An open problem's check works out the numbers its key shows and keeps each, keep(\"dots\", given.a + given.b), for {kept.dots} where the key shows it. This one keeps nothing: what it returns is not used."],
  ["open keeps", { text: "Draw 3 + 4 dots and explain.", open: true, given: { a: 3, b: 4 }, look_for: { en: ["{kept.dots} dots in all."] } },
    { check: 'keep("dots", given.a + given.b)' },
    "ok"],
  ["open look_for typed", { text: "Draw 3 + 4 dots and explain.", open: true, given: { a: 3, b: 4 }, look_for: { en: ["8 dots in all."] } }, {},
    "look look_for says 8, which the problem does not state, and nothing worked it out. Write a number the words give as {given.name}, and one worked out as {kept.name}, kept by the problem's check. Where the problem has one answer, give it answer and check, and where any of several answers is right, varies = true with a check that tests one."],
  ["open no check", { text: "Explain why a square is a rectangle.", open: true, look_for: { en: ["Four right angles."] } }, {},
    "ok"],
  ["parts ok", { text: "A box is 3 by 4 by 5.", given: { l: 3, w: 4, h: 5 },
    part: [{ text: { en: "Find the base area." }, answer: "12" }, { text: { en: "Find the volume." }, answer: "60" }] },
    { part: [{ check: "given.l * given.w" }, { check: "given.l * given.w * given.h" }] },
    { "p1.a": "ok", "p1.b": "ok" }],
  ["parts wrong", { text: "A box is 3 by 4 by 5.", given: { l: 3, w: 4, h: 5 },
    part: [{ text: { en: "Find the base area." }, answer: "12" }, { text: { en: "Find the volume." }, answer: "61" }] },
    { part: [{ check: "given.l * given.w" }, { check: "given.l * given.w * given.h" }] },
    { "p1.a": "ok", "p1.b": "FAIL The pack states 61 but check gives 60." }],
  ["parts unread given", { text: "A box is 3 by 4 by 5, and 9 more.", given: { l: 3, w: 4, h: 5, extra: 9 },
    part: [{ text: { en: "Find the base area." }, answer: "12" }, { text: { en: "Find the volume." }, answer: "60" }] },
    { part: [{ check: "given.l * given.w" }, { check: "given.l * given.w * given.h" }] },
    { "p1.a": "look The problem gives extra, and no check reads it. A number the problem gives is one its answer comes from: read given.extra in the check. Where it is there to be left out, as in a problem that asks which number is not needed, the check says so on a line of its own: extra(given.extra).", "p1.b": "ok" }],
  ["parts keep twice", { text: "A box is 3 by 4 by 5.", given: { l: 3, w: 4, h: 5 },
    part: [{ text: { en: "Find the base area." }, answer: "12" }, { text: { en: "Find the volume." }, answer: "60" }] },
    { part: [{ check: 'keep("a", given.l)\ngiven.l * given.w' }, { check: 'keep("a", given.w)\ngiven.l * given.w * given.h' }] },
    { "p1.a": "ok", "p1.b": "FAIL Two parts keep a: 3 and 4. Give each value a name of its own." }],
  ["parts open part", { text: "A box is 3 by 4 by 5.", given: { l: 3, w: 4, h: 5 },
    part: [{ text: { en: "Find the base area." }, answer: "12" }, { text: { en: "Explain how you know." }, open: true, look_for: { en: ["Uses 12."] } }] },
    { part: [{ check: "given.l * given.w" }, {}] },
    { "p1.a": "look The problem gives h, and no check reads it. A number the problem gives is one its answer comes from: read given.h in the check. Where it is there to be left out, as in a problem that asks which number is not needed, the check says so on a line of its own: extra(given.h).", "p1.b": "ok" }],
  ["key ray wrong", { text: "Solve \\(2x > 6\\) and graph it.", answer: "x > 3", show_as: "math", figure: LINE, key_figure: { ...LINE, shade: [[3, "left", "closed"]] } },
    { check: 'solve_ineq(2, -6, ">")' },
    "FAIL key_figure shades x ≤ 3, and the answer is x > 3. The key's picture has to show the answer: a ray is [where it starts, \"left\" or \"right\", \"open\" or \"closed\"], and a stretch is [from, to, \"open\" or \"closed\", \"open\" or \"closed\"]."],
  ["key ray ok", { text: "Solve \\(2x > 6\\) and graph it.", answer: "x > 3", show_as: "math", figure: LINE, key_figure: { ...LINE, shade: [[3, "right", "open"]] } },
    { check: 'solve_ineq(2, -6, ">")' },
    "ok"],
  ["key point wrong", { text: "Where do \\(y = x + 2\\) and \\(y = 3x\\) meet?", answer: "(1, 3)", show_as: "math", figure: PLANE, key_figure: { ...PLANE, points: [[2, 5, "{}"]] } },
    { check: "let x = 2 / (3 - 1)\nPoint(x, x * 3)" },
    "FAIL key_figure plots (2, 5), and the answer is (1, 3). The key's picture has to show the answer: plot the point where the answer is."],
  ["key point ok", { text: "Where do \\(y = x + 2\\) and \\(y = 3x\\) meet?", answer: "(1, 3)", show_as: "math", figure: PLANE, key_figure: { ...PLANE, points: [[1, 3, "{}"]], lines: [[0, 2, 1, 3], [0, 0, 1, 2]] } },
    { check: "let x = 2 / (3 - 1)\nPoint(x, x * 3)" },
    "FAIL key_figure draws a line through (0, 0) and (1, 2), which does not pass through the answer, (1, 3)."],
  ["key typed number", { text: "What is 3 + 4?", given: { a: 3, b: 4 }, answer: "7", figure: { number_bond: ["", 3, 4] }, key_figure: { number_bond: [8, 3, 4] } },
    { check: "given.a + given.b" },
    "look key_figure has 8 where the worksheet's picture leaves a place empty. It is not the answer, 7, nor a value the check kept, so nothing checked it. To draw the answer there, write \"{}\", and its sign or unit after it: \"{}°\". For a number worked out on the way, keep it in the check: keep(\"name\", value)."],
  ["open key typed", { text: "Draw 3 + 4 dots and explain.", open: true, given: { a: 3, b: 4 }, figure: { number_bond: ["", 3, 4] }, key_figure: { number_bond: [8, 3, 4] }, look_for: { en: ["Dots drawn."] } }, {},
    "look key_figure has 8 where the worksheet's picture leaves a place empty. The problem does not state it, and nothing worked it out. Write a number the words give as {given.name}, and one worked out as {kept.name}, kept by the problem's check. Where the problem has one answer, give it answer and check, and where any of several answers is right, varies = true with a check that tests one."],
];

function problemOf(shared, own) {
  const p = { id: "p1", level: "practice", ...structuredClone(shared) };
  if (typeof p.text === "string") p.text = { en: p.text };
  if (p.part) p.part = p.part.map((part, i) => ({ ...part, ...((own.part || [])[i] || {}) }));
  for (const [k, v] of Object.entries(own)) if (k !== "part") p[k] = v;
  return p;
}
function said(r) { return !r.ok ? "FAIL " + (r.notes || []).join(" | ") : (r.doubts || []).length ? "look " + r.doubts.join(" | ") : "ok"; }

for (const [name, shared, own, expected] of FIXTURES) {
  test(name, () => {
    const langs = typeof shared.text === "object" && !Array.isArray(shared.text) ? Object.keys(shared.text) : ["en"];
    const pack = { checker: "dsl", langs, problem: [problemOf(shared, own)] };
    const drawn = checkDrawn(structuredClone(pack));
    const got = Object.fromEntries(drawn.map((r) => [r.id, said(r)]));
    assert.deepEqual(got, typeof expected === "string" ? { p1: expected } : expected);
  });
}

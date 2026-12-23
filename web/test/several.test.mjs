// A problem with more than one answer to it: choices, parts, several known mistakes, an answer in each language, an
// answer that may vary, one that is about right, and one with an explanation to read. Each rule here takes what a
// teacher writes on such a sheet, and each test also holds what the rule must still stop.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { K, wasm, checkDrawn, reportToKitResults } from "./helpers.mjs";
const require = createRequire(import.meta.url);
require("../themes.js");
require("../figures.js");
const P = require("../pages.js");

function checked(pack) { return checkDrawn({ checker: "dsl", ...pack }); }

// One problem through the checker: "ok", "look: " and what is to be looked at again, or its notes.
function run(problem) {
  const text = typeof problem.text === "string" ? { en: problem.text } : problem.text;
  const result = checked({ langs: Object.keys(text), problem: [{ id: "p", level: "practice", ...problem, text }] })[0];
  return !result.ok ? result.notes.join(" ") : result.doubts.length ? "look: " + result.doubts.join(" ") : "ok";
}

// A pack of one problem, checked, with the key and the sheet it prints. Math to typeset is shown as ⟦its LaTeX⟧.
const EXAMPLE = { answer: "5", check: "2 + 3", text: { en: "2 + 3?", es: "¿2 + 3?" }, steps: { en: ["Add.", "So {}."], es: ["Suma.", "Son {}."] } };
function packOf(problem, more = {}) {
  const langs = more.langs || ["en"], said = (words) => Object.fromEntries(langs.map((l) => [l, words]));
  return { checker: "dsl", langs, grade: 5, title: said("T"), example: EXAMPLE, ...more,
    problem: [{ id: "p1", level: "practice", hints: said(["A.", "B.", "C."]), solution: said(["One.", "So {}."]), work: said("Work."), ...problem,
      text: typeof problem.text === "string" ? said(problem.text) : problem.text }] };
}
const plain = (html) => html.replace(/<span[^>]*data-tex="([^"]*)"[^>]*>.*?<\/span>/g, (all, tex) => "⟦" + tex.replace(/&quot;/g, '"').replace(/&amp;/g, "&") + "⟧")
  .replace(/<br>/g, "⏎").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();
function made(problem, more, lang) {
  const pack = packOf(problem, more), all = checked(pack), results = all.filter((result) => !/^example/.test(result.id)), found = P.fromChecks(all);
  const key = P.answerKey(pack, lang || pack.langs[0], found.traps, found.kept), sheet = P.worksheet(pack, lang || pack.langs[0], found.kept);
  const said = (result) => (result.open ? "open" : result.ok ? ((result.doubts || []).length ? "look" : "ok") : result.notes.join(" "));
  const within = (html, css) => [...html.slice(html.indexOf('class="problems')).matchAll(new RegExp('<(?:div|p|ol) class="(?:cols )?' + css + '"[^>]*>(.*?)</(?:div|ol)>', "gs"))].map((m) => plain(m[1]));
  // The letters of the choices that are the answer, as the page finds them.
  const chosen = K.chosenLetters(K.inLanguage(pack.problem[0], pack.langs[0]));
  return { results, chosen, ok: results.map(said).join(" | "), key, sheet, answers: within(key, "answer"), traps: within(key, "trap"), glance: plain((/<section class="glance">(.*?)<\/section>/s.exec(key) || ["", ""])[1]),
    steps: [...key.matchAll(/<ol lang="[^"]*"[^>]* class="solution">(.*?)<\/ol>/gs)].map((m) => plain(m[1])) };
}
// One line of the math engine's language: what it gives, or ERROR and why it is refused.
const value = (code) => { const out = wasm.evalDsl(code, {}); return out.error ? "ERROR " + out.error : out.formatted; };

/* ---------- how many answers a question has ---------- */

test("an equation the problem asks to solve, answered with one of its two solutions, is sent back to be looked at", () => {
  const dropped = run({ text: "Solve x^2 = {given.n}.", answer: "7", given: { n: 49 }, check: "sqrt(given.n)" });
  assert.match(dropped, /^look: The problem asks to solve x\^2 = 49, which has 2 solutions, -7 and 7, and the answer gives one\./);
  assert.match(run({ text: "Solve \\(x^2 - 5x + 6 = 0\\).", answer: "3", given: { b: 5, c: 6 }, check: "(given.b + sqrt(given.b * given.b - 4 * given.c)) / 2" }), /asks to solve x\^2 - 5x \+ 6 = 0, which has 2 solutions, 2 and 3/);
  assert.match(run({ text: { es: "Resuelve x^2 = {given.n}." }, answer: "7", given: { n: 49 }, check: "sqrt(given.n)" }), /^look: The problem asks to solve/);
  // Both solutions, a solution the words ask for, an equation with one solution and an equation nobody asked to solve.
  assert.equal(run({ text: "Solve x^2 = {given.n}.", answer: "±7", given: { n: 49 }, check: "P(1, 0, -given.n).roots()" }), "ok");
  assert.equal(run({ text: "Solve x^2 = {given.n} for the positive solution.", answer: "7", given: { n: 49 }, check: "sqrt(given.n)" }), "ok");
  assert.equal(run({ text: "Solve x^2 = {given.n}, where x > 0.", answer: "7", given: { n: 49 }, check: "sqrt(given.n)" }), "ok");
  assert.equal(run({ text: "Solve 2x + 3 = 11.", answer: "4", check: "(11 - 3) / 2" }), "ok");
  assert.equal(run({ text: "A square has area {given.n}, so s^2 = {given.n}. How long is a side?", answer: "7", given: { n: 49 }, check: "sqrt(given.n)" }), "ok");
});

test("an inequality whose sign a check only types is sent back, and one it works out or builds is not", () => {
  assert.match(run({ text: "Solve -2x > 6.", answer: "x > -3", check: 'join(["x > ", 6 / -2], "")' }),
    /^look: check types the sign of x > -3 itself, so nothing worked out which way it points: dividing by a number below zero turns it\. Have the kit solve the inequality: \(-2 \* P\("x"\)\)\.where\(">", 6\) is x < -3/);
  assert.equal(run({ text: "Solve -2x > 6.", answer: "x < -3", check: 'let a = -2\njoin([if a < 0 { "x < " } else { "x > " }, 6 / a], "")' }), "ok");
  assert.equal(run({ text: "Solve -2x > 6.", answer: "x < -3", show_as: "math", check: 'P("x").mul(-2).where(">", 6)' }), "ok");
  // A comparison of two numbers is not an inequality in a letter.
  assert.equal(run({ text: "Write <, > or = between 3/4 and 2/3.", answer: "3/4 > 2/3", check: 'let a = 3 / 4\nlet b = 2 / 3\njoin([a, if a > b { ">" } else if a < b { "<" } else { "=" }, b], " ")' }), "ok");
});

test("greatest and least refuse a tie between two things unless the check says what a tie gives", () => {
  assert.equal(value('greatest(record("Rosa", 3 / 4, "Theo", 5 / 8))'), "Rosa");
  assert.equal(value('least(record("Rosa", 3 / 4, "Theo", 5 / 8))'), "Theo");
  assert.match(value('greatest(record("Rosa", 3 / 4, "Theo", 6 / 8))'), /^ERROR .*greatest found a tie: Rosa and Theo both come to 3\/4, so neither is the greatest\. Say what a tie gives/);
  assert.equal(value('greatest(record("Rosa", 3 / 4, "Theo", 6 / 8), "Same")'), "Same");
  // Points weighed by an objective: 3x + 4y here.
  assert.equal(value("greatest([Point(0, 6), Point(4, 2), Point(2, 0)], [3, 4])"), "(0, 6)");
  assert.match(value("greatest([Point(0, 6), Point(8, 0), Point(2, 0)], [3, 4])"), /^ERROR .*greatest found a tie: \(0, 6\) and \(8, 0\) both come to 24/);
  assert.equal(value('greatest([Point(0, 6), Point(8, 0), Point(2, 0)], [3, 4], "any point between them")'), "any point between them");
  // The greatest of plain numbers is that number however many times it comes.
  assert.equal(value("greatest([5 / 8, 3 / 4, 1 / 2, 6 / 8])"), "3/4");
  assert.match(run({ text: "Rosa ran 3/4 of a mile and Theo ran 6/8 of a mile. Who ran farther?", answer: "Rosa", check: 'greatest(record("Rosa", 3 / 4, "Theo", 6 / 8))' }),
    /^check could not be used\. greatest found a tie: Rosa and Theo both come to 3\/4/);
});

/* ---------- several known mistakes ---------- */

const SUM = { text: "Add {given.a} and {given.b}.", answer: "7/12", given: { a: "1/4", b: "1/3" }, check: "given.a + given.b" };
const TOPS = "let a = Fraction(given.a)\nlet b = Fraction(given.b)\n(a.top + b.top) / (a.bottom + b.bottom)";
const PRODUCT = "let a = Fraction(given.a)\nlet b = Fraction(given.b)\n(a.top + b.top) / (a.bottom * b.bottom)";

test("each known mistake has a table of its own, and the key prints what each leads to beside its words", () => {
  const two = made({ ...SUM, trap: [{ gives: TOPS, mistake: { en: "adds the tops and adds the bottoms" } }, { gives: PRODUCT, mistake: { en: "adds the tops over the product of the bottoms" } }] });
  assert.equal(two.ok, "ok");
  assert.deepEqual(two.results[0].traps, ["2/7", "1/6"]);
  assert.deepEqual(two.traps, ["The gap gives: ⟦\\frac{2}{7}⟧ adds the tops and adds the bottoms", "The gap gives: ⟦\\frac{1}{6}⟧ adds the tops over the product of the bottoms"]);
  // One trap as code is still one mistake, printed as it was.
  const one = made({ ...SUM, trap: TOPS });
  assert.deepEqual([one.ok, one.results[0].traps, one.traps], ["ok", ["2/7"], ["The gap gives: ⟦\\frac{2}{7}⟧"]]);
});

test("a trap that returns several mistakes as one list is refused, and so is one that is right or says what another says", () => {
  const A = "let a = Fraction(given.a)\nlet b = Fraction(given.b)\n";
  assert.match(run({ ...SUM, trap: A + "[(a.top + b.top) / (a.bottom + b.bottom), (a.top + b.top) / (a.bottom * b.bottom)]" }),
    /^trap gives 2 answers, 2\/7, 1\/6, where the answer is one\. One mistake leads to one answer\. For several known mistakes, give each a table of its own: \[\[problem\.trap\]\]/);
  assert.match(run({ ...SUM, trap: A + "[given.a + given.b, (a.top + b.top) / (a.bottom + b.bottom)]" }), /where the answer is one, and one of them is the right answer\./);
  assert.match(run({ ...SUM, trap: [{ gives: "given.a + given.b", mistake: { en: "x" } }, { gives: TOPS, mistake: { en: "y" } }] }), /^Trap 1 gives the right answer, 7\/12/);
  assert.match(run({ ...SUM, trap: [{ gives: TOPS, mistake: { en: "x" } }, { gives: "let a = Fraction(given.a)\nlet b = Fraction(given.b)\n(b.top + a.top) / (b.bottom + a.bottom)", mistake: { en: "y" } }] }),
    /^trap 1 and trap 2 both give 2\/7, so the key could not tell the two mistakes apart\./);
  assert.match(run({ ...SUM, trap: [{ gives: "F(2, 7)", mistake: { en: "x" } }] }), /^trap only writes the wrong answer down/);
  // One mistake that does lead to several answers is one table, and a trap with fewer answers than the answer is as it was.
  const kept = { text: "Solve x^2 - {given.b}x = 0, where x is not 0.", given: { b: 5 }, answer: "5", check: 'filter(P(1, -given.b, 0).roots(), "x", x != 0)' };
  assert.equal(run({ ...kept, trap: [{ gives: "P(1, -given.b, 0).roots()", mistake: { en: "keeps the solution that is ruled out" } }] }), "ok");
  assert.equal(run({ text: "Solve x^2 = {given.n}.", given: { n: 49 }, answer: "±7", check: "P(1, 0, -given.n).roots()", trap: "sqrt(given.n)" }), "ok");
});

/* ---------- an answer in each language ---------- */

const DAYS = 'let days = if language == "es" { ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"] } else { ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] }\n';
const DAY = { text: { en: "Today is Monday. What day is it in {given.more} days?", es: "Hoy es lunes. ¿Qué día será en {given.more} días?" }, given: { more: 4 }, show_as: "text",
  answer: { en: "Friday", es: "viernes" }, check: DAYS + "days[mod(1 + given.more, known(7))]" };

test("a word answer is stated in each language, checked in each, and printed in each", () => {
  const both = { langs: ["en", "es"] };
  const day = made({ ...DAY, trap: DAYS + "days[mod(given.more, 7)]", solution: { en: ["Count on.", "It is {}."], es: ["Cuenta.", "Es {}."] } }, both, "both");
  assert.equal(day.ok, "ok");
  assert.deepEqual(day.answers, ["Answer: Friday Respuesta: viernes"]);
  assert.deepEqual(day.traps, ["The gap gives: Thursday El error da: jueves"]);
  assert.deepEqual(day.steps, ["Count on. It is Friday .", "Cuenta. Es viernes ."]);
  assert.deepEqual(day.results[0].traps, [{ en: "Thursday", es: "jueves" }]);
  // The list at the top of a key in both languages has the answer in each.
  assert.match(day.glance, /1 Friday \/ viernes$/);
  // On a sheet in one of the two languages, that language's answer.
  assert.deepEqual(made(DAY, both, "es").answers, ["Respuesta: viernes"]);
  assert.match(made(DAY, both, "en").glance, /Friday/);
});

test("a word a problem gives in each language is printed in each, and its check reads the one being checked", () => {
  const start = { text: { en: "Today is {given.start}. What day is it in {given.more} days?", es: "Hoy es {given.start}. ¿Qué día será en {given.more} días?" },
    given: { more: 4, start: { en: "Monday", es: "lunes" } }, show_as: "text", answer: { en: "Friday", es: "viernes" },
    check: DAYS + "days[mod(positionOf(days, given.start) + given.more, known(7))]",
    solution: { en: ["Count on from {given.start}.", "It is {}."], es: ["Cuenta desde el {given.start}.", "Es {}."] } };
  const day = made(start, { langs: ["en", "es"] }, "both");
  assert.equal(day.ok, "ok");
  assert.match(plain(day.sheet), /Today is Monday\. What day is it in 4 days\? Hoy es lunes\. ¿Qué día será en 4 días\?/);
  assert.deepEqual(day.steps, ["Count on from Monday. It is Friday .", "Cuenta desde el lunes. Es viernes ."]);
  assert.deepEqual(K.givenIn(start.given, "es"), { more: 4, start: "lunes" });
  assert.deepEqual(K.givenIn(start.given, "fr"), { more: 4, start: "Monday" });
  assert.equal(K.givenIn({ more: 4 }, "es").more, 4);
  // The word is the one the check reads: a different day in one language gives a different answer there.
  assert.equal(run({ ...start, given: { more: 4, start: { en: "Monday", es: "martes" } } }), "In es: The pack states viernes but check gives sábado.");
  // Where the answer is the same in every language the check runs once, with the first language's word.
  assert.equal(run({ text: start.text, given: start.given, answer: "5", check: 'positionOf(["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"], given.start) + given.more' }), "ok");
});

test("an answer in each language that is wrong in one, or that only its check typed, is refused", () => {
  assert.equal(run({ ...DAY, answer: { en: "Friday", es: "jueves" } }), "In es: The pack states jueves but check gives viernes.");
  assert.match(run({ ...DAY, check: 'if language == "es" { "viernes" } else { "Friday" }' }), /^check only writes the answer down/);
  // language is the language being checked, and there is none where the answer is stated once.
  assert.match(run({ text: "Today is Monday. What day is it in {given.more} days?", given: { more: 4 }, show_as: "text", answer: "Friday", check: DAYS + "days[mod(1 + given.more, known(7))]" }),
    /^check could not be used\. language names the language an answer is read in, and a check has it where the problem gives its answer in each language/);
});

/* ---------- choices ---------- */

const GREATEST = { text: "Which of these fractions is the greatest?", answer: "3/4", check: "max(5 / 8, 3 / 4, 1 / 2, 2 / 3)" };

test("choices on a sheet with a grid are lettered, and the key prints the letter of the one that is the answer", () => {
  const one = made({ ...GREATEST, choices: ["5/8", "3/4", "1/2", "2/3"],
    trap: 'let fractions = [Fraction(5, 8), Fraction(3, 4), Fraction(1, 2), Fraction(2, 3)]\nfractions[positionOfLargest(map(fractions, "f", f.bottom))]' });
  assert.equal(one.ok, "ok");
  assert.equal(one.chosen, "B");
  assert.deepEqual([one.answers, one.traps], [["Answer: B ⟦\\frac{3}{4}⟧"], ["The gap gives: A ⟦\\frac{5}{8}⟧"]]);
  assert.match(one.glance, /^Answers at a glance 1 B ⟦\\frac\{3\}\{4\}⟧$/);
  // The sheet prints the choices to circle in place of a line to write on, and the key fills in the right one.
  assert.match(one.sheet, /<ol class="options"><li><span class="letter">A<\/span>/);
  assert.ok(!/answer-line/.test(one.sheet.slice(one.sheet.indexOf('class="problems'))));
  assert.match(one.key, /<li class="right"><span class="letter">B<\/span>/);
  assert.equal((one.key.match(/<li class="right">/g) || []).length, 1);
  // The numbers the choices print are numbers the problem states: the check may work from them.
  assert.equal(run({ ...GREATEST, choices: ["5/8", "3/4", "1/2", "2/3"] }), "ok");
});

test("choices where none is the answer, or where two are, are refused", () => {
  assert.match(run({ ...GREATEST, choices: ["5/8", "4/5", "1/2", "2/3"] }), /^None of the choices is the answer, 3\/4\./);
  assert.match(run({ ...GREATEST, text: "Which is the greatest?", check: "max(5 / 8, 3 / 4, 1 / 2, 6 / 8)", choices: ["5/8", "3/4", "1/2", "6/8"] }),
    /^Choice D \(6\/8\) is the answer too, written another way, so a student who circles it is right and the key says otherwise\./);
  const product = { text: "Multiply out (x + 2)(x + 3).", show_as: "math", answer: "x^2 + 5x + 6", check: '(P("x") + 2) * (P("x") + 3)' };
  assert.match(run({ ...product, choices: ["x^2 + 5x + 6", "x^2 + 6", "6 + 5x + x^2"] }), /^Choice C \(6 \+ 5x \+ x\^2\) is the answer too/);
  assert.equal(run({ ...product, choices: ["x^2 + 5x + 6", "x^2 + 6", "x^2 + 6x + 5"] }), "ok");
});

test("a problem that asks for every choice that fits states them all, and the key prints each letter", () => {
  const all = made({ text: "Which of these are multiples of {given.of}?", given: { of: 6 }, answer: "18, 42, 54", choices: [18, 26, 42, 54, 64],
    check: 'filter([18, 26, 42, 54, 64], "n", mod(n, given.of) == 0)' });
  assert.deepEqual([all.ok, all.chosen, all.answers], ["ok", "A, C, D", ["Answer: A, C, D 18, 42, 54"]]);
  assert.equal((all.key.match(/<li class="right">/g) || []).length, 3);
  // Fractions of one value are told apart by how they are written.
  const equal = { text: "Which of these are equal to {given.to}?", given: { to: "2/3" }, answer: "4/6, 10/15", choices: ["4/6", "6/8", "10/15"],
    check: 'filter([Fraction(4, 6), Fraction(6, 8), Fraction(10, 15)], "f", f.equivalent(Fraction(given.to)))' };
  assert.deepEqual([run(equal), K.chosenLetters({ id: "p", level: "practice", ...equal, text: { en: equal.text } })], ["ok", "A, C"]);
});

test("choices that are words are given in each language, in one order", () => {
  const parity = { text: { en: "Is {given.n} even or odd?", es: "¿Es {given.n} par o impar?" }, given: { n: 14 }, show_as: "text", answer: { en: "even", es: "par" },
    check: 'let kinds = if language == "es" { ["par", "impar"] } else { ["even", "odd"] }\nkinds[mod(given.n, known(2))]' };
  const words = made({ ...parity, choices: { en: ["odd", "even"], es: ["impar", "par"] } }, { langs: ["en", "es"] }, "both");
  assert.deepEqual([words.ok, words.chosen, words.answers], ["ok", "B", ["Answer: B even Respuesta: B par"]]);
  assert.match(plain(words.sheet), /A odd \/ impar B even \/ par/);
  assert.match(words.glance, /1 B even \/ par$/);
  assert.match(run({ ...parity, choices: { en: ["odd", "even"], es: ["par", "impar"] } }), /^The answer is choice B in en and A in es\. Give the choices in the same order in each language/);
});

/* ---------- answers that vary ---------- */

const BETWEEN = { text: "Write a fraction between {given.low} and {given.high}.", given: { low: "1/3", high: "1/2" }, answer: "2/5", varies: true,
  check: "answer > given.low && answer < given.high" };

test("where answers vary, the check tests an answer, takes the example and refuses each answer listed as wrong", () => {
  const vary = made({ ...BETWEEN, wrong: ["1/2", "1/4"] });
  assert.equal(vary.ok, "ok");
  assert.deepEqual(vary.answers, ["Answers vary. For example: ⟦\\frac{2}{5}⟧"]);
  assert.match(vary.glance, /1 for example ⟦\\frac\{2\}\{5\}⟧/);
  // One of a few right answers: fits says whether the answer being tested is that value, as any check would.
  const domain = { text: "Restrict the domain of (x - 3)^2 so that it has an inverse.", show_as: "math", varies: true, check: 'fits(P("x").where(">=", 3)) || fits(P("x").where("<=", 3))' };
  assert.equal(run({ ...domain, answer: "x \\ge 3", wrong: ["x \\ge 0", "x > 3"] }), "ok");
  assert.equal(run({ ...domain, answer: "x \\le 3", wrong: ["x \\ge 0"] }), "ok");
  // A trap is an answer the check has to refuse.
  assert.equal(run({ ...BETWEEN, wrong: ["1/2"], trap: "1 / (Fraction(given.high).bottom + 2)" }), "ok");
  assert.match(run({ ...BETWEEN, wrong: ["1/2"], trap: "let low = Fraction(given.low)\nlet high = Fraction(given.high)\n(low.top + high.top) / (low.bottom + high.bottom)" }), /^The trap gives 2\/5, and check takes that as a right answer/);
});

test("a check that takes a wrong answer, refuses the example or does not look at the answer is refused", () => {
  assert.equal(run({ ...BETWEEN, answer: "3/5", wrong: ["1/2"] }), "The pack states 3/5 as a right answer, and check refuses it.");
  assert.match(run({ ...BETWEEN, check: "answer > given.low", wrong: ["1/2", "1/4"] }), /^check takes 1\/2, which the pack lists as wrong\. It has to refuse every answer that is not right\.$/);
  assert.match(run({ ...BETWEEN, check: "given.low < given.high", wrong: ["1/2"] }), /^check does not look at the answer\./);
  assert.match(run({ ...BETWEEN }), /^Where answers vary \(varies = true\) the pack lists answers that are wrong, as wrong = \["1\/2", "1\/4"\]/);
  assert.match(run({ ...BETWEEN, check: "answer", wrong: ["1/2"] }), /a check tests the answer it is handed and returns true or false/);
  assert.match(run({ ...BETWEEN, wrong: ["1/2"], cross_check: "answer > 0" }), /^cross_check takes 1\/2, which the pack lists as wrong/);
});

/* ---------- about right ---------- */

const CANS = { text: "A class collected {given.first} cans and then {given.second}. About how many is that?", given: { first: 398, second: 487 }, answer: "900", within: "50",
  check: "given.first + given.second" };

test("an answer that is about right is taken when the check lands as near as within says, and the key prints what is accepted", () => {
  const cans = made({ ...CANS, unit: { en: "cans" }, trap: "floor(given.first / 100) * 100 + floor(given.second / 100) * 100" });
  assert.equal(cans.ok, "ok");
  assert.deepEqual([cans.answers, cans.traps], [["Answer: about 900 cans (accept 850 to 950)"], ["The gap gives: 700 cans"]]);
  // A check may work such an answer out with a point in it, and a list has one distance for all or one for each.
  const line = { text: "A line of fit goes through (0, {given.b}) and ({given.x}, {given.y}).", given: { b: 49, x: 10, y: 83 } };
  assert.equal(run({ ...line, answer: "3.4", within: "0.5", check: "(given.y - given.b) / given.x" }), "ok");
  const both = made({ ...line, answer: "3.5, 50", within: ["0.5", "5"], check: "[(given.y - given.b) / given.x, given.b]" });
  assert.deepEqual([both.ok, both.answers], ["ok", ["Answer: about 3.5, 50 (accept 3 to 4; accept 45 to 55)"]]);
});

test("an answer further off than within allows, a trap inside it, and within on words are refused", () => {
  assert.match(run({ ...CANS, answer: "1000" }), /^The pack states about 1000, and takes 950 to 1050, but check gives 885\./);
  assert.match(run({ ...CANS, trap: "given.first + given.second + 10" }), /^The trap gives 895, which is as near the stated answer as within allows, so the key would take it\./);
  assert.match(run({ ...CANS, answer: "about nine hundred" }), /^within goes with an answer that is a number or a list of numbers/);
  assert.match(run({ ...CANS, within: "0" }), /^within is how far from the stated answer an answer may be, a number above 0/);
  assert.match(run({ ...CANS, answer: "900, 1", within: ["50", "1", "2"], check: "[given.first + given.second, 1]" }), /^within has 3 numbers and the answer has 2\./);
});

/* ---------- parts ---------- */

const GARDEN = { id: "garden", text: "A garden is {given.long} m long and {given.wide} m wide.", given: { long: 8, wide: 5 },
  solution: { en: ["The fence is {answer.a} m.", "The area is {answer.b} m², and {kept.half} is half of it."] },
  part: [{ text: { en: "How long is its fence?" }, answer: "26", unit: { en: "m" }, check: "2 * (given.long + given.wide)", trap: "given.long + given.wide" },
    { text: { en: "What is its area?" }, answer: "40", unit: { en: "m²" }, check: 'keep("half", given.long * given.wide / 2)\ngiven.long * given.wide' },
    { text: { en: "Explain which is more." }, open: true, look_for: { en: ["Says they measure different things."] } }] };

test("the parts of a problem share its words and its numbers, and each is checked, lettered and printed on its own", () => {
  const garden = made(GARDEN);
  assert.equal(garden.ok, "ok | ok | open");
  assert.deepEqual(garden.results.map((result) => [result.id, result.of, result.part]), [["garden.a", "garden", "a"], ["garden.b", "garden", "b"], ["garden.c", "garden", "c"]]);
  assert.deepEqual([garden.answers, garden.traps], [["Answer: 26 m", "Answer: 40 m²"], ["The gap gives: 13 m"]]);
  assert.match(garden.glance, /1 \(a\) 26 m \(b\) 40 m²$/);
  // The solution states each part's answer in its place, and prints what any part's check kept.
  assert.deepEqual(garden.steps, ["The fence is 26 m. The area is 40 m², and 20 is half of it."]);
  // The sheet letters the parts, and gives each room to work in and a place to answer. An open part has no line.
  const sheet = garden.sheet.slice(garden.sheet.indexOf('class="problems'));
  assert.deepEqual([...sheet.matchAll(/<span class="part">\((.)\)<\/span>/g)].map((m) => m[1]), ["a", "b", "c"]);
  assert.equal((sheet.match(/class="answer-line"/g) || []).length, 2);
  assert.equal((sheet.match(/class="work"/g) || []).length, 3);
  assert.match(plain(garden.key), /\(c\) Explain which is more\. What to look for Says they measure different things\. No program can check this one\./);
});

test("a part that is wrong fails alone, and what the shared solution writes has to be kept by some part", () => {
  const wrong = made({ ...GARDEN, part: [GARDEN.part[0], { ...GARDEN.part[1], answer: "41" }, GARDEN.part[2]] });
  assert.equal(wrong.ok, "ok | The pack states 41 but check gives 40. | open");
  const unkept = checked(packOf({ ...GARDEN, solution: { en: ["{answer.a} and {answer.b}, and {kept.third}."] } })).filter((result) => result.of === "garden");
  assert.match(unkept[0].notes.join(" "), /\{kept\.third\} is written in the problem's solution, and check keeps no value by that name/);
  // A part reads the picture and the given numbers of its problem, and its text is the problem's and then its own.
  assert.equal(K.partOf({ ...GARDEN, text: { en: GARDEN.text } }, 1).text.en, "A garden is {given.long} m long and {given.wide} m wide. What is its area?");
});

/* ---------- the things of a list answer, one at a time ---------- */

test("a list answer is printed thing by thing where the key has a place for each", () => {
  const split = made({ text: "Two numbers add to {given.total}. The second is {given.gap} more than the first. What are they, the smaller first?", given: { total: 24, gap: 6 },
    answer: "9, 15", check: "let small = (given.total - given.gap) / 2\n[small, small + given.gap]",
    solution: { en: ["Half of what is left is {answer.1}.", "\\({answer.1} + {given.gap} = {answer.2}\\)"] },
    figure: { bond: ["{given.total}", "?", "?"] }, key_figure: { bond: ["{given.total}", "{answer.1}", "{answer.2}"] } });
  assert.equal(split.ok, "ok");
  assert.deepEqual(split.steps, ["Half of what is left is 9 . ⟦{9} + 6 = {}⟧⟦15⟧"]);
  // Each place in the key's picture holds its own thing, marked as the answer is, and not the whole list.
  const drawn = split.key.slice(split.key.indexOf('class="problems'));
  assert.ok(/class="[^"]*checked[^"]*"[^>]*>9</.test(drawn) && /class="[^"]*checked[^"]*"[^>]*>15</.test(drawn), drawn.slice(0, 1500));
  assert.ok(!/>9, 15<\/text>/.test(drawn));
  // A place past the end of the list prints as it is written, for the validator to refuse.
  assert.match(plain(made({ text: "What is 2 + 3?", answer: "5", check: "2 + 3", solution: { en: ["It is {answer.2}.", "So {}."] } }).key), /It is \{answer\.2\}\./);
});

/* ---------- two worked examples, and two methods side by side ---------- */

test("a sheet shows one worked example or two, and an example can solve its problem two ways side by side", () => {
  const two = { text: { en: "Find {given.a} × {given.b} two ways." }, given: { a: 15, b: 14 }, answer: "210",
    check: 'keep("tens", given.a * known(10))\nkeep("double", given.a * 2)\ngiven.a * given.b',
    method: [{ name: { en: "Partial products" }, steps: { en: ["{given.a} × 10 = {kept.tens}", "Add the rest to get {}."] } },
      { name: { en: "Double and halve" }, steps: { en: ["Double {given.a} to get {kept.double}.", "{kept.double} × 7 = {}"] } }] };
  const pack = packOf({ text: "What is 2 + 2?", answer: "4", check: "2 + 2" }, { example: [two, EXAMPLE] });
  const results = checked(pack), found = P.fromChecks(results), sheet = P.worksheet(pack, "en", found.kept);
  assert.deepEqual(results.map((result) => [result.id, result.ok]), [["example", true], ["example2", true], ["p1", true]]);
  assert.equal((sheet.match(/<section class="example">/g) || []).length, 2);
  assert.match(plain(sheet), /Find 15 × 14 two ways\. Partial products 15 × 10 = 150 Add the rest to get 210 \. Double and halve Double 15 to get 30\. 30 × 7 = 210 Answer: 210/);
  assert.equal((sheet.match(/<div class="method">/g) || []).length, 2);
  // A value a method writes has to be one the example's check kept.
  const lost = checked(packOf({ text: "What is 2 + 2?", answer: "4", check: "2 + 2" }, { example: { ...two, check: "given.a * given.b" } }))[0];
  assert.match(lost.notes.join(" "), /\{kept\.tens\} is written in the problem's steps, and check keeps no value by that name/);
});

/* ---------- solve and explain ---------- */

test("a checked problem can say what to look for in the explanation, and the key says which of the two a program read", () => {
  const seats = { text: "A hall has {given.rows} rows of {given.seats} chairs. How many chairs are there? Explain how you know.", given: { rows: 6, seats: 7 }, answer: "42",
    check: "given.rows * given.seats", look_for: { en: ["Says there are {given.rows} equal groups of {given.seats}."] } };
  const explained = made(seats);
  assert.equal(explained.ok, "ok");
  assert.match(plain(explained.key), /Answer: 42 What to look for Says there are 6 equal groups of 7\. A program checked the answer, not the explanation\. Read the student's thinking\./);
  // A pack in a language of its own gives the words for these only when a problem needs them.
  const SOMETIMES = ["lookFor", "notChecked", "explanation", "varies", "forExample", "about", "accept"];
  const always = Object.fromEntries(Object.keys(P.WORDS.en).filter((word) => !SOMETIMES.includes(word)).map((word) => [word, /\{\}/.test(P.WORDS.en[word]) ? "x {}" : "x"]));
  const ht = (problem, words = {}) => () => P.answerKey(packOf(problem, { langs: ["ht"], example: { ...EXAMPLE, text: { ht: "2 + 3?" }, steps: { ht: ["A.", "{}."] } },
    words: { ht: { ...always, ...words } } }), "ht", {}, {});
  const sum = { text: "2 + 2?", answer: "4", check: "2 + 2" };
  assert.doesNotThrow(ht(sum));
  assert.throws(ht({ ...sum, look_for: { ht: ["x"] } }), /In ht, the pack has no lookFor word/);
  assert.throws(ht({ ...sum, look_for: { ht: ["x"] } }, { lookFor: "x" }), /In ht, the pack has no explanation word/);
  assert.doesNotThrow(ht({ ...sum, look_for: { ht: ["x"] } }, { lookFor: "x", explanation: "x" }));
  const vary = { ...sum, check: "answer == 4", varies: true, wrong: ["5"] };
  assert.throws(ht(vary), /In ht, the pack has no varies word/);
  assert.doesNotThrow(ht(vary, { varies: "x", forExample: "x" }));
  // Where answers vary, what to look for says what every right answer has, and the line about the explanation is not printed.
  assert.doesNotThrow(ht({ ...vary, look_for: { ht: ["x"] } }, { varies: "x", forExample: "x", lookFor: "x" }));
  assert.throws(ht({ ...sum, within: "1" }), /In ht, the pack has no about word/);
  assert.doesNotThrow(ht({ ...sum, within: "1" }, { about: "x {}", accept: "x {low} x {high}" }));
});

test("bilingual glance prints both localized answers when they differ and shares identical ones once", () => {
  const mkPack = (langs) => ({
    checker: "dsl", langs, grade: 6, numbers: { es: { decimal: "," } },
    title: { en: "Units", es: "Unidades" }, example: false,
    problem: [
      { id: "debt", level: "practice", answer: langs[0] === "es" ? "-1250,5" : "-1250.5", unit: { en: "dollars", es: "dólares" },
        given: { owed: langs[0] === "es" ? "1250,5" : "1250.5" }, check: "0 - given.owed",
        text: { en: "Owes {given.owed}.", es: "Debe {given.owed}." }, work: { en: "W.", es: "W." },
        hints: { en: ["1", "2", "3"], es: ["1", "2", "3"] }, solution: { en: ["{}."], es: ["{}."] } },
      { id: "cold", level: "practice", answer: langs[0] === "es" ? "-3,5" : "-3.5", unit: { en: "°C", es: "°C" },
        given: { b: langs[0] === "es" ? "3,5" : "3.5" }, check: "0 - given.b",
        text: { en: "Below {given.b}.", es: "Bajo {given.b}." }, work: { en: "W.", es: "W." },
        hints: { en: ["1", "2", "3"], es: ["1", "2", "3"] }, solution: { en: ["{}."], es: ["{}."] } },
      { id: "juice", level: "practice", answer: "350", unit: { en: "mL", es: "mL" },
        given: { a: 200, b: 150 }, check: "given.a + given.b",
        text: { en: "{given.a} + {given.b}", es: "{given.a} + {given.b}" }, work: { en: "W.", es: "W." },
        hints: { en: ["1", "2", "3"], es: ["1", "2", "3"] }, solution: { en: ["{}."], es: ["{}."] } },
    ],
  });
  const glanceOf = (pack, mode) => {
    const res = checked(pack), found = P.fromChecks(res);
    const html = P.answerKey(pack, mode, found.traps, found.kept);
    return plain((/<section class="glance">(.*?)<\/section>/s.exec(html) || ["", ""])[1]);
  };
  const enFirst = mkPack(["en", "es"]);
  const gBothEn = glanceOf(enFirst, "both");
  assert.match(gBothEn, /1 -1250\.5 dollars \/ -1250,5 dólares/);
  assert.match(gBothEn, /2 -3\.5°C \/ -3,5°C/);
  assert.match(gBothEn, /3 350 mL$/);
  const gEn = glanceOf(enFirst, "en"), gEs = glanceOf(enFirst, "es");
  assert.ok(gEn.includes("-1250.5 dollars") && !gEn.includes("/"));
  assert.ok(gEs.includes("-1250,5 dólares") && !gEs.includes("/"));

  const esFirst = mkPack(["es", "en"]);
  const gBothEs = glanceOf(esFirst, "both");
  assert.match(gBothEs, /1 -1250,5 dólares \/ -1250\.5 dollars/);
  assert.match(gBothEs, /2 -3,5°C \/ -3\.5°C/);
  assert.match(gBothEs, /3 350 mL$/);
});

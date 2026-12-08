// The key prints an answer the way the pack writes it, and each language's way. Each rule here prints a form a
// teacher expects to see, and each test also holds what the rule must still stop.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const K = require("../core.js");
require("../themes.js");
const Figures = require("../figures.js");
const P = require("../pages.js");

const F = K.F;
// One problem through the checker: "ok", "look: " and what is to be looked at again, or its notes.
function run(problem) {
  const result = K.checkProblem({ id: "p", level: "practice", ...problem, text: typeof problem.text === "string" ? { en: problem.text } : problem.text });
  return !result.ok ? result.notes.join(" ") : result.doubts.length ? "look: " + result.doubts.join(" ") : "ok";
}
const value = (code) => { const out = K.runCheck("return " + code + ";", null, null); return out.error ? "ERROR " + out.error : String(out.value); };
// What show writes for an answer as the pack states it, and as LaTeX.
const shows = (answer, show_as) => { const stated = K.statedOf({ answer, show_as }); return K.show(stated.value, stated.form, stated.style); };
const typesets = (answer, show_as) => { const stated = K.statedOf({ answer, show_as }); return K.tex(stated.value, stated.form, stated.style); };

// A pack of one problem, and what its key and its sheet print. Math to typeset is shown as ⟦its LaTeX⟧.
const EXAMPLE = { answer: "5", check: "return 2 + 3;", text: { en: "2 + 3?", es: "¿2 + 3?" }, steps: { en: ["Add.", "So {}."], es: ["Suma.", "Son {}."] } };
function packOf(problem, more = {}) {
  const langs = more.langs || ["en"], said = (words) => Object.fromEntries(langs.map((l) => [l, words]));
  return { langs, grade: 5, benchmarks: ["MA.4.FR.2.2"], title: said("T"), example: EXAMPLE, ...more,
    problem: [{ id: "p1", level: "practice", hints: said(["A.", "B.", "C."]), solution: said(["One.", "So {}."]), work: said("Work."), ...problem,
      text: typeof problem.text === "string" ? said(problem.text) : problem.text }] };
}
const plain = (html) => html.replace(/<span[^>]*data-tex="([^"]*)"[^>]*>.*?<\/span>/g, (all, tex) => "⟦" + tex.replace(/&quot;/g, '"').replace(/&amp;/g, "&") + "⟧")
  .replace(/<br>/g, "⏎").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"');
function key(problem, more, lang) {
  const pack = packOf(problem, more), results = K.checkPack(pack), result = results[results.length - 1];
  const html = P.answerKey(pack, lang || pack.langs[0], result.trap !== undefined ? { p1: result.trap } : {}, { p1: result.kept || {} });
  const part = (css) => { const found = new RegExp('<div class="cols ' + css + '">(.*?)</div>', "s").exec(html.slice(html.indexOf('class="problems')));
    return found ? plain(found[1]).replace(/^[^:]*: /, "") : undefined; };
  return { ok: result.ok ? (result.doubts.length ? "look" : "ok") : result.notes.join(" "), answer: part("answer"), trap: part("trap"), html };
}
const sheet = (problem, more, lang) => { const pack = packOf(problem, more); return P.worksheet(pack, lang || pack.langs[0]); };

/* ---------- a fraction as it is written ---------- */

test("a fraction whose writing is the answer is built as written, and the key prints it so", () => {
  assert.equal(value("Fraction(9, 12)"), "9/12");
  assert.equal(value("Fraction(3, 4).over(12)"), "9/12");
  assert.equal(value("Fraction(F(3, 4)).over(12)"), "9/12");
  assert.equal(value("Fraction(26, 10).mixed()"), "2 6/10");
  assert.equal(value("Mixed(2, 6, 10)"), "2 6/10");
  assert.equal(value("Mixed(2, 6, 10).improper()"), "26/10");
  assert.equal(value("Mixed(2, 6, 10).simplest()"), "2 3/5");
  assert.equal(value("Fraction(12, 20).simplest()"), "3/5");
  assert.equal(value("Fraction(8, 4).mixed()"), "2");
  assert.equal(value("Fraction(4, 1)"), "4/1");
  assert.equal(value("Fraction(-9, 12)"), "-9/12");
  assert.equal(value("Fraction(9, 12).value().add(F(1, 4))"), "1");
  const twelfths = { text: "Write 3/4 as a fraction with denominator 12.", answer: "9/12", check: "return Fraction(3, 4).over(12);", trap: "return Fraction(3, 12);" };
  assert.deepEqual([key(twelfths).ok, key(twelfths).answer, key(twelfths).trap], ["ok", "⟦\\frac{9}{12}⟧", "⟦\\frac{3}{12}⟧"]);
  assert.equal(key({ ...twelfths, answer: "\\frac{9}{12}", show_as: "math" }).ok, "ok");
  assert.equal(key({ text: "Write 2.6 as a mixed number in tenths.", answer: "2 6/10", check: 'return Fraction(F("2.6")).over(10).mixed();' }).answer, "⟦2\\frac{6}{10}⟧");
  assert.equal(key({ text: "Write 4 as a fraction.", answer: "4/1", check: "return Fraction(4, 1);" }).answer, "⟦\\frac{4}{1}⟧");
  // The writing is checked: the same number written another way is not the answer.
  assert.equal(run({ ...twelfths, answer: "3/4" }), "The pack states 3/4 but check gives 9/12.");
  assert.equal(run({ ...twelfths, answer: "18/24" }), "The pack states 18/24 but check gives 9/12.");
  assert.equal(run({ text: "Write 1/2 with denominator 8.", answer: "1/2", check: "return Fraction(1, 2).over(8);" }), "The pack states 1/2 but check gives 4/8.");
  // What cannot be written is refused, with why.
  assert.equal(value("Fraction(3, 4).over(10)"), "ERROR 3/4 cannot be written over 10 with a whole number on top: that would be 7.5/10.");
  assert.match(value("Fraction(1.5, 4)"), /^ERROR/);
  assert.equal(value("Fraction(3, 0)"), "ERROR Fraction takes a bottom above 0.");
  assert.match(value("Mixed(2, 6)"), /^ERROR Mixed takes the wholes, a top and a bottom: Mixed\(2, 6, 10\) is 2 6\/10\./);
});

test("a stated fraction that is not in lowest terms needs a check that says its writing is the answer", () => {
  const sloppy = { text: "Add 7/20 and 5/20. Give the answer in simplest form.", answer: "12/20", check: "return F(7, 20).add(F(5, 20));" };
  assert.match(run(sloppy), /^The pack states 12\/20, which is not in lowest terms, and check gives the number 3\/5: a number says nothing of how it is written\. Where the written fraction is the answer, check builds it from the problem's numbers: Fraction\(9, 12\), Fraction\(3, 4\)\.over\(12\), Mixed\(2, 6, 10\)\. Where it is not, state 3\/5\.$/);
  assert.equal(run({ ...sloppy, answer: "3/5" }), "ok");
  assert.match(run({ text: "What is 13/5 as a mixed number?", answer: "2 6/10", check: "return F(13, 5).mul(1);" }), /^The pack states 2 6\/10, which is not in lowest terms, and check gives the number 2 3\/5/);
  assert.match(run({ text: "Half of 8.", answer: "4/1", check: "return 8 / 2;" }), /^The pack states 4\/1, which is not in lowest terms, and check gives the number 4/);
  // In a list too, where an item's writing is its own.
  const list = { text: "Take 1/4 from 3/4, and add 1/4 to 3/4.", answer: "2/4, 1" };
  assert.match(run({ ...list, check: "return [F(3, 4).sub(F(1, 4)), F(3, 4).add(F(1, 4))];" }), /^The pack states 2\/4, 1, with a fraction that is not in lowest terms, and check gives numbers/);
  assert.equal(run({ ...list, check: "return [Fraction(3 - 1, 4), F(3, 4).add(F(1, 4))];" }), "ok");
  assert.equal(run({ ...list, answer: "1/2, 1", check: "return [F(3, 4).sub(F(1, 4)), F(3, 4).add(F(1, 4))];" }), "ok");
  // Where show_as asks for another form, the writing is not what prints, and a number is enough.
  assert.equal(run({ ...sloppy, show_as: "decimal" }), "ok");
  assert.equal(shows("12/20", "decimal"), "0.6");
  assert.equal(shows("14/10", "mixed"), "1 2/5");
  assert.equal(shows("2 6/10", "fraction"), "13/5");
  // A problem that hands its own number back in simplest form still does, and a trap can leave it as it was.
  const simplest = { text: "Write 12/20 in simplest form.", answer: "3/5", check: "return F(12, 20);", trap: "return Fraction(12, 20);" };
  assert.deepEqual([key(simplest).ok, key(simplest).answer, key(simplest).trap], ["ok", "⟦\\frac{3}{5}⟧", "⟦\\frac{12}{20}⟧"]);
});

/* ---------- the places a number is stated to ---------- */

test("a number keeps the places it is stated to, and a value beside it keeps its own", () => {
  assert.equal(shows("4.0"), "4.0");
  assert.equal(shows("172.0"), "172.0");
  assert.equal(shows("2.010"), "2.010");
  assert.equal(shows("6.10%"), "6.10%");
  assert.equal(shows("4.0", "decimal"), "4.0");
  assert.equal(shows("4.0", "math"), "4.0");
  assert.equal(shows("0.75"), "0.75");
  const rounded = { text: "Round 3.96 to the nearest 0.1.", answer: "4.0", check: 'return rounded(F("3.96"), F("0.1"));', trap: 'return F(floor(F("3.96").mul(10)), 10);' };
  assert.deepEqual([key(rounded).ok, key(rounded).answer, key(rounded).trap], ["ok", "4.0", "3.9"]);
  // The places are the stated answer's own: a check's value beside it is named as it is, 0.78 and not 0.780.
  assert.equal(run({ text: "Round 0.7777 to the nearest 0.001.", answer: "0.778", check: 'return rounded(F("0.7777"), F("0.01"));' }), "The pack states 0.778 but check gives 0.78.");
  assert.equal(key({ ...rounded, answer: "3.00", text: "3 and 0.", check: "return 3 + 0;", trap: "return F(31, 10).mul(1);" }).trap, "3.1");
  // And they belong to the form they were written in: 0.25 shown as a percent is 25%.
  assert.equal(K.show(F(1, 4), "percent", K.readNumber("0.25").style), "25%");
  // The number is still compared as a number, so 4.0 matches a check that gives 4.
  assert.equal(run({ ...rounded, answer: "4.00" }), "ok");
  assert.equal(run({ ...rounded, answer: "4.1" }), "The pack states 4.1 but check gives 4.");
});

test("a decimal that ends is printed however long it is, and one too long for a key says so", () => {
  assert.equal(K.show(F(4).mul(F(10).pow(-13)), "decimal"), "0.0000000000004");
  assert.equal(run({ text: "Write 4 × 10^-13 as a decimal.", answer: "0.0000000000004", check: "return F(4).mul(F(10).pow(-13));" }), "ok");
  assert.throws(() => K.show(F(1, 3), "decimal"), /1\/3 has no exact decimal form\. If its digits repeat, show it with show_as = "repeating"\./);
  assert.throws(() => K.show(F(1).div(F(2).pow(41)), "decimal"), /has 41 places after its point, more than a key prints\. Show it with show_as = "scientific"\./);
});

/* ---------- commas at the thousands ---------- */

test("thousands have their commas: always in money and from ten thousand, and from one thousand where the pack writes them", () => {
  assert.equal(K.show(F("1628.89"), "money"), "$1,628.89");
  assert.equal(K.show(F("12345.5"), "decimal"), "12,345.5");
  assert.equal(K.show(F(34206)), "34,206");
  assert.equal(shows("4,206"), "4,206");
  assert.equal(shows("4206"), "4206", "a year stays 2024");
  assert.equal(shows("2024"), "2024");
  assert.equal(shows("13 000"), "13,000");
  assert.equal(shows("1,234.50"), "1,234.50");
  assert.equal(typesets("4,206"), "4{,}206");
  const savings = { text: "$1,000 is saved at 5% a year. How much is there after 10 years?", answer: "$1,628.89", check: 'return rounded(F(1000).mul(F("1.05").pow(10)), F("0.01"));' };
  assert.deepEqual([key(savings).ok, key(savings).answer], ["ok", "$1,628.89"]);
  // A value beside a stated 4,206 has its commas too.
  assert.equal(key({ text: "4,000 and 206 more.", answer: "4,206", check: "return 4000 + 206;", trap: "return 4000 - 206;" }).trap, "3,794");
  assert.equal(key({ text: "4000 and 206 more.", answer: "4206", check: "return 4000 + 206;", trap: "return 4000 - 206;" }).trap, "3794");
});

/* ---------- money ---------- */

test("money prints with the sign it is stated with, in its place, and whole amounts without cents", () => {
  assert.equal(shows("$35"), "$35");
  assert.equal(shows("$35.00"), "$35.00");
  assert.equal(shows("$3.5"), "$3.50");
  assert.equal(shows("€230.30"), "€230.30");
  assert.equal(shows("2.50 €"), "2.50 €");
  assert.equal(shows("£3.20"), "£3.20");
  assert.equal(shows("R$ 5.00"), "R$ 5.00");
  assert.equal(shows("47¢"), "47¢");
  assert.equal(shows("-$5"), "-$5");
  assert.equal(shows("$0.129"), "$0.129");
  assert.equal(typesets("€230.30"), "\\text{€}230.30");
  assert.equal(typesets("$35"), "\\$35");
  const bills = { text: "Mia has a $20 bill, a $10 bill and a $5 bill. How much money does she have?", answer: "$35", check: "return 20 + 10 + 5;", trap: "return 20 + 10;" };
  assert.deepEqual([key(bills).ok, key(bills).answer, key(bills).trap], ["ok", "$35", "$30"]);
  // Beside whole dollars, an amount with cents shows them.
  assert.equal(key({ ...bills, trap: 'return F("30.5").mul(1);' }).trap, "$30.50");
  assert.equal(key({ text: "One dollar buys 0.9212 euros. How many euros do $250 buy?", answer: "€230.30", check: 'return F(250).mul(F("0.9212"));' }).answer, "€230.30");
  assert.equal(key({ text: "A quarter, 2 dimes and 2 pennies.", answer: "47¢", check: 'return coin("quarter") + 2 * coin("dime") + 2 * coin("penny");' }).answer, "47¢");
  assert.equal(key({ text: "A 30-ounce jar costs $3.87. What does one ounce cost?", answer: "$0.129", check: 'return F("3.87").div(30);' }).answer, "$0.129");
  // The amount is still checked as a number, whatever its sign.
  assert.equal(run({ ...bills, answer: "$36" }), "The pack states $36 but check gives $35.");
  assert.equal(run({ text: "One dollar buys 0.9212 euros. How many euros do $250 buy?", answer: "€230.25", check: 'return F(250).mul(F("0.9212"));' }), "The pack states €230.25 but check gives €230.30.");
  // A bare number shown as money is still refused, and so is money that never ends as a decimal.
  assert.match(run({ ...bills, answer: "35", show_as: "money" }), /State money the way the key prints it, with its sign: answer = "\$35\.00"/);
  assert.throws(() => K.show(F(1, 3), "money"), /1\/3 dollars does not end as a decimal, so it is not an amount of money/);
  // Two signs, or a sign with a percent, are not a number.
  assert.equal(K.readNumber("$5€"), null);
  assert.equal(K.readNumber("$5%"), null);
});

/* ---------- a degree sign ---------- */

test("an angle is stated with its degree sign, which stands against the number", () => {
  assert.equal(shows("72°"), "72°");
  assert.equal(shows("53.1°"), "53.1°");
  assert.equal(shows("22 1/2°"), "22 1/2°");
  assert.equal(typesets("72°"), "72^\\circ");
  assert.equal(typesets("22 1/2°"), "22\\frac{1}{2}^\\circ");
  const third = { text: "Two angles of a triangle are 48° and 60°. What is the third angle?", answer: "72°", check: "return known(180) - 48 - 60;" };
  assert.deepEqual([key(third).ok, key(third).answer], ["ok", "72°"]);
  assert.equal(key({ ...third, answer: "72^\\circ", show_as: "math" }).ok, "ok");
  // A unit that is a sign stands against its number, and a word a space off.
  assert.equal(key({ ...third, answer: "72", unit: { en: "°" } }).answer, "72°");
  assert.equal(key({ ...third, answer: "72", unit: { en: "degrees" } }).answer, "72 degrees");
  assert.equal(run({ ...third, answer: "62°" }), "The pack states 62° but check gives 72°.");
});

/* ---------- a list, item by item ---------- */

test("a list of numbers is printed item by item, each in its form", () => {
  const lunch = { text: "A juice costs $1.25 and a sandwich costs twice as much. What does each cost?", answer: "$1.25, $2.50", check: 'return [F("1.25"), F("1.25").mul(2)];' };
  assert.deepEqual([key(lunch).ok, key(lunch).answer], ["ok", "$1.25, $2.50"]);
  const walks = { text: "Ana walks 1/4 of a mile twice. Ben walks 1/4 of a mile 3 times.", answer: "1/2, 3/4", check: "return [F(1, 4).add(F(1, 4)), F(1, 4).mul(3)];" };
  assert.equal(key(walks).answer, "⟦\\frac{1}{2}, \\frac{3}{4}⟧");
  assert.equal(key({ ...walks, answer: "0.5, 0.75" }).answer, "0.5, 0.75");
  assert.equal(key({ ...walks, show_as: "decimal" }).answer, "0.5, 0.75");
  assert.equal(key({ ...walks, show_as: "percent", answer: "0.5, 0.75" }).answer, "50%, 75%");
  assert.equal(key({ ...walks, answer: "50%, 75%" }).answer, "50%, 75%");
  assert.equal(key({ ...lunch, answer: "1.25, 2.5", show_as: "money" }).answer, "$1.25, $2.50");
  assert.equal(key({ text: "1 1/2 and 1 1/4 more.", answer: "1 1/2, 2 3/4", check: 'return [F("1 1/2").mul(1), F("1 1/2").add(F("1 1/4"))];' }).answer, "⟦1\\frac{1}{2}, 2\\frac{3}{4}⟧");
  // What the gap gives is written like the answer beside it.
  assert.equal(key({ ...lunch, trap: 'return [F("1.25"), F("1.25").add(2)];' }).trap, "$1.25, $3.25");
  // A number in a list gets no comma it was not written with: they would read as more items.
  assert.equal(key({ text: "12,500 and 500 more, and 20,000 less 500.", answer: "13000, 19500", check: "return [12500 + 500, 20000 - 500];" }).answer, "13000, 19500");
  assert.equal(key({ text: "12,500 and 500 more, and 20,000 less 500.", answer: "13,000, 19,500", check: "return [12500 + 500, 20000 - 500];" }).answer, "13,000, 19,500");
  // Text that only looks like a list is left as it is written: no room after its comma, or words in it.
  assert.equal(K.readItems("7,5"), null);
  assert.equal(K.readItems("3, x"), null);
  assert.equal(K.readItems("12"), null);
  assert.equal(key({ text: "Rosa and Ana, in order.", answer: "Ana, Rosa", check: 'return ["Rosa", "Ana"].sort().join(", ");' }).answer, "Ana, Rosa");
  // Math in a list is typeset as before.
  assert.equal(key({ text: "Solve 2x^2 + 5x - 3 = 0.", answer: "-3, \\frac{1}{2}", show_as: "math", check: "return P(2, 5, -3).roots();" }).answer, "⟦-3, \\frac{1}{2}⟧");
});

test("several of a problem's own numbers, each asked for in another form, are handed back as a list", () => {
  const each = { text: "Write each as a decimal: 1/2, 3/4 and 5/8.", answer: "0.5, 0.75, 0.625", check: "return [F(1, 2), F(3, 4), F(5, 8)];" };
  assert.equal(run(each), "ok");
  assert.equal(key(each).answer, "0.5, 0.75, 0.625");
  assert.equal(run({ text: "Write 0.35 and 0.6 as fractions.", answer: "7/20, 3/5", check: 'return [F("0.35"), F("0.6")];' }), "ok");
  assert.equal(run({ text: "What are 1/4 and 1/2 as percents?", answer: "25%, 50%", check: "return [F(1, 4), F(1, 2)];" }), "ok");
  // One of them may be in the form asked for already, and how many there are may be said.
  assert.equal(run({ text: "Write these 3 fractions in simplest form: 2/4, 3/5, 6/8.", answer: "1/2, 3/5, 3/4", check: "return [F(2, 4), F(3, 5), F(6, 8)];" }), "ok");
  assert.equal(run({ text: { en: "Write 1/2 and 3/4 as decimals.", es: "Escribe 1/2 y 3/4 como decimales." }, answer: "0.5, 0.75", check: "return [F(1, 2), F(3, 4)];" }), "ok");
  // The answers are still checked, and a wrong one is named the way the list is written.
  assert.equal(run({ ...each, answer: "0.5, 0.75, 0.628" }), "The pack states 0.5, 0.75, 0.628 but check gives 0.5, 0.75, 0.625.");
  // What it still stops: the same writing back, another number in the problem, a number the problem does not state,
  // answers typed where there is something to work out, a list of another length, and a language that states others.
  const REFUSED = /^check only writes the answer down/;
  assert.match(run({ ...each, answer: "1/2, 3/4, 5/8" }), REFUSED);
  assert.match(run({ text: "Ana has 1/2 of a pie and Ben has 3/4. Each eats 5 slices. Write each as a decimal.", answer: "0.5, 0.75", check: "return [F(1, 2), F(3, 4)];" }), REFUSED);
  assert.match(run({ text: "Write each as a decimal: 1/2 and 3/4.", answer: "0.5, 0.8", check: "return [F(1, 2), F(4, 5)];" }), REFUSED);
  assert.match(run({ text: "Add 1/4 to 1/4, and 1/4 to 1/2.", answer: "1/2, 3/4", check: "return [F(1, 2), F(3, 4)];" }), REFUSED);
  assert.match(run({ text: "Two numbers add to 10 and differ by 4.", answer: "7, 3", check: "return [7, 3];" }), REFUSED);
  assert.match(run({ ...each, answer: "0.5, 0.75" }), REFUSED);
  assert.match(run({ text: { en: "Write 1/2 and 3/4 as decimals.", es: "Escribe 1/2 y 3/5 como decimales." }, answer: "0.5, 0.75", check: "return [F(1, 2), F(3, 4)];" }), REFUSED);
});

test("a number a check puts together as text is compared as text, and the pack is told to return the number", () => {
  const third = { text: "Two angles of a triangle are 48.5° and 60°. What is the third angle?", answer: "71.5°" };
  const hint = " The value is the same, and check returns it as text, which is compared as it is written. Return the number itself: the key writes it the way the pack states it.";
  assert.equal(run({ ...third, check: 'return F(known(180)).sub(F("48.5")).sub(60) + "°";' }), "The pack states 71.5° but check gives 143/2°." + hint);
  assert.equal(run({ ...third, check: 'return F(known(180)).sub(F("48.5")).sub(60);' }), "ok");
  assert.equal(run({ text: "Half of 9.", answer: "4.5", check: 'return "" + F(9).div(2);' }), "The pack states 4.5 but check gives 9/2." + hint);
  // Only where the value is the same, and never for a bare fraction, which against another may be a date.
  assert.equal(run({ text: "Half of 9.", answer: "4.6", check: 'return "" + F(9).div(2);' }), "The pack states 4.6 but check gives 9/2.");
  assert.equal(run({ text: "The 12th of the 6th month, as month/day.", answer: "1/2", check: 'return 6 + "/" + 12;' }), "The pack states 1/2 but check gives 6/12.");
});

/* ---------- LaTeX that would print as code ---------- */

test("an answer written in LaTeX and not typeset is refused, since the key would print its code", () => {
  const coded = { text: "Write 3/4 with denominator 12.", answer: "\\frac{9}{12}", check: "return '\\\\frac{' + (3 * 3) + '}{' + (4 * 3) + '}';" };
  assert.equal(run(coded), 'The answer \\frac{9}{12} is written in LaTeX. Add show_as = "math", so the key typesets it.');
  assert.equal(run({ ...coded, show_as: "math" }), "ok");
  assert.equal(run({ text: "3 squared, as a power.", answer: "3^{2}", check: "return 3 + '^{' + 2 + '}';" }), 'The answer 3^{2} is written in LaTeX. Add show_as = "math", so the key typesets it.');
  // Text the pack means as text is still text, and a caret among words is no LaTeX.
  assert.equal(run({ ...coded, show_as: "text" }), "ok");
  assert.equal(run({ text: "Write 3 to the power 2 as you would type it.", answer: "3^2", check: "return 3 + '^' + 2;" }), "ok");
});

/* ---------- a unit that agrees with its number ---------- */

test("a unit has a word for each count its language tells apart", () => {
  const unit = { en: { one: "hour", other: "hours" }, es: { one: "hora", other: "horas" } };
  const boat = { text: "A boat goes 12 miles at 12 miles an hour. How long does the trip take?", answer: "1", unit, check: "return 12 / 12;", trap: "return 12 * 12;" };
  assert.deepEqual([key(boat).ok, key(boat).answer, key(boat).trap], ["ok", "1 hour", "144 hours"]);
  assert.match(key(boat).html, /<section class="glance">.*?<\/span>1 hour<\/li>/s);
  // Beside the blank on the worksheet the unit is the one for many, which gives nothing away.
  assert.match(sheet(boat), /<span class="unit">hours<\/span>|hours<\/span>/);
  assert.ok(!/>hour</.test(sheet(boat)));
  // A fraction below one written as a fraction takes the word for one, and a decimal takes the other: 0.75 hours.
  assert.equal(key({ ...boat, text: "9 miles at 12 miles an hour.", answer: "3/4", check: "return F(9, 12);", trap: "return F(12, 9);" }).answer, "⟦\\frac{3}{4}⟧ hour");
  assert.equal(key({ ...boat, text: "9 miles at 12 miles an hour.", answer: "3/4", check: "return F(9, 12);", trap: "return F(12, 9);" }).trap, "⟦\\frac{4}{3}⟧ hours");
  assert.equal(key({ ...boat, text: "9 miles at 12 miles an hour.", answer: "0.75", check: "return F(9, 12);", trap: undefined }).answer, "0.75 hours");
  assert.equal(key({ ...boat, text: "18 miles at 12 miles an hour.", answer: "1 1/2", check: "return F(18, 12);", trap: undefined }).answer, "⟦1\\frac{1}{2}⟧ hours");
  assert.equal(key({ ...boat, answer: "1.0", check: "return rounded(F(12, 12), F(1, 10));", trap: undefined, text: "12 miles at 12 miles an hour, to 1/10 of an hour." }).answer, "1.0 hours");
  // Each language goes by its own counts, and a language with more of them names more.
  assert.equal(key(boat, { langs: ["en", "es"] }, "es").answer, "1 hora");
  const seats = { text: { ar: "٣ في ٤" }, answer: "12", check: "return 3 * 4;", trap: "return 3 + 4;", unit: { ar: { few: "مقاعد", many: "مقعدًا", other: "مقعد" } } };
  const arabic = { langs: ["ar"], words: { ar: Object.fromEntries(Object.keys(P.WORDS.en).map((word) => [word, word === "grade" ? "{}" : "x"])) }, example: { ...EXAMPLE, text: { ar: "٢ و ٣" }, steps: { ar: ["x", "{}"] } } };
  assert.deepEqual([key(seats, arabic).answer, key(seats, arabic).trap], ["12 مقعدًا", "7 مقاعد"]);
  // One word for every count is still one word.
  assert.equal(key({ ...boat, unit: { en: "h" } }).answer, "1 h");
});

/* ---------- line breaks ---------- */

test("a line break in a problem's words is kept, and an empty line leaves a gap", () => {
  const plans = { text: "Plan A: $21 to join, then $5 a game.\nPlan B: $8 a game.\n\nAfter how many games do the two plans cost the same?\n", answer: "7", check: "return 21 / (8 - 5);" };
  assert.match(plain(sheet(plans)), /Plan A: \$21 to join, then \$5 a game\.⏎Plan B: \$8 a game\.⏎⏎After how many games do the two plans cost the same\?(?!⏎)/);
  assert.match(plain(key(plans).html), /Plan A: \$21 to join, then \$5 a game\.⏎Plan B: \$8 a game\.⏎⏎After how many games/);
  // A break is a break only: the words are still made safe, and math in them is still typeset.
  assert.match(sheet({ ...plans, text: "Half <b>\nof 3/4" }), /Half &lt;b&gt;<br>of <span class="tex" data-tex="\\frac\{3\}\{4\}">/);
  // Words on one line are as they were.
  assert.ok(!/<br>/.test(sheet({ ...plans, text: "Plan A: $21 to join, then $5 a game. Plan B: $8 a game. When do they cost the same?" })));
});

test("a step of the worked example takes the checked answer at {}, as a step of a solution does", () => {
  const html = sheet({ text: "3 + 4?", answer: "7", check: "return 3 + 4;" });
  assert.match(html, /<ol class="ex-steps"><li>Add\.<\/li><li>So <span class="checked">5<\/span>\.<\/li><\/ol>/);
  assert.ok(!html.includes("{}"));
});

/* ---------- math on a picture ---------- */

test("math in a label of a picture is drawn with its signs, since nothing typesets it there", () => {
  assert.equal(K.labelMath("x^{2} + 5x + 6"), "x² + 5x + 6");
  assert.equal(K.labelMath("\\sqrt{3}/2"), "√3/2");
  assert.equal(K.labelMath("\\frac{1}{2}"), "1/2");
  assert.equal(K.labelMath("\\pi r^2"), "πr²");
  assert.equal(K.labelMath("a_1"), "a₁");
  assert.equal(K.labelMath("a_{n+1}"), "aₙ₊₁");
  assert.equal(K.labelMath("3 × 10^{-4}"), "3 × 10⁻⁴");
  assert.equal(K.labelMath("(-\\frac{\\sqrt{3}}{2}, -\\frac{1}{2})"), "(-√3/2, -1/2)");
  assert.equal(K.labelMath("90^\\circ"), "90°");
  // Plain labels are as they were, and a power with no raised sign of its own keeps its caret.
  assert.equal(K.labelMath("6 cm"), "6 cm");
  assert.equal(K.labelMath("?"), "?");
  assert.equal(K.labelMath("e^{2q}"), "e^2q");
  const sides = { shape: [[0, 0], [5, 0], [5, 3], [0, 3]], sides: ["x^{2}", "\\sqrt{3}/2", "", ""] };
  const drawn = Figures.draw(sides, null, ["en"]).html;
  assert.ok(drawn.includes(">x²<") && drawn.includes(">√3/2<") && drawn.includes('aria-label="x², √3/2"') && !drawn.includes("x^{2}") && !drawn.includes("\\sqrt"));
  // On the key a math answer put on the picture at {} has its powers raised.
  const area = { text: "A rectangle is x + 3 by x + 2. What is its area?", answer: "x^2 + 5x + 6", show_as: "math", check: 'return P(1, 3).mul(P(1, 2));',
    figure: { shape: [[0, 0], [5, 0], [5, 3], [0, 3]], sides: ["x + 3", "x + 2", "", ""] }, key_figure: { shape: [[0, 0], [5, 0], [5, 3], [0, 3]], sides: ["x + 3", "x + 2", "{}", ""] } };
  const keyed = key(area);
  assert.equal(keyed.ok, "ok");
  assert.ok(keyed.html.includes(">x² + 5x + 6</text>") && !keyed.html.includes(">x^2 + 5x + 6</text>") && !keyed.html.includes(">x^{2}"));
});

/* ---------- how a language writes its numbers ---------- */

const COMMA = { numbers: { es: { decimal: "," } }, langs: ["es"] };
test("a language that writes 1.234,5 is read that way and printed that way", () => {
  const bottles = { text: "Una botella tiene {given.litros} litros. ¿Cuántos litros hay en 3 botellas?", answer: "7,5", given: { litros: "2,5" }, check: "return F(given.litros).mul(3);", trap: "return F(given.litros).add(3);" };
  const made = key(bottles, COMMA);
  assert.deepEqual([made.ok, made.answer, made.trap], ["ok", "7,5", "5,5"]);
  assert.match(plain(made.html), /Una botella tiene 2,5 litros\./);
  // The text is read the language's way: 2.500 is two thousand five hundred and 1,5 is one and a half.
  const steps = { text: "Ana da 2.500 pasos cada día. ¿Cuántos pasos da en 1,5 días?", answer: "3.750", check: 'return F(2500).mul(F("1.5"));' };
  assert.deepEqual([key(steps, COMMA).ok, key(steps, COMMA).answer], ["ok", "3.750"]);
  // Money, a percent, a list with semicolons and a number on a picture all go the same way.
  assert.equal(key({ text: "Un kilo cuesta 2,50 €. ¿Cuánto cuestan 1,5 kilos?", answer: "3,75 €", check: 'return F("2.50").mul(F("1.5"));' }, COMMA).answer, "3,75 €");
  assert.equal(key({ text: "¿Qué parte de 40 es 3? En porcentaje.", answer: "7,5%", check: "return F(3, 40);" }, COMMA).answer, "7,5%");
  assert.equal(key({ text: "Una cinta de 5 metros: 1/4 y 3/4 de ella.", answer: "1,25; 3,75", check: "return [F(5, 4), F(5, 4).mul(3)];" }, COMMA).answer, "1,25; 3,75");
  const line = { text: "¿Qué número marca el punto A?", answer: "2,5", check: "return F(figure.points[0][0]);", figure: { line: [0, 5], step: "0.5", labels: [0, 5], points: [["2.5", "A"]] },
    key_figure: { line: [0, 5], step: "0.5", labels: "all", points: [["2.5", "{}"]] } };
  const ticks = [...key(line, COMMA).html.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]);
  assert.deepEqual(ticks.slice(-12), ["0", "0,5", "1", "1,5", "2", "2,5", "3", "3,5", "4", "4,5", "5", "2,5"]);
  // In math a decimal comma takes braces, so no gap follows it.
  assert.equal(K.tex(F("12345.5"), "decimal", { marks: K.marksIn(COMMA.numbers, "es") }), "12.345{,}5");
  assert.equal(K.show(F("12345.5"), "decimal", { marks: K.marksIn({ fr: { decimal: ",", thousands: " " } }, "fr") }), "12\u00a0345,5");
  assert.equal(K.tex(F("12345.5"), "decimal", { marks: K.marksIn({ fr: { decimal: ",", thousands: " " } }, "fr") }), "12\\,345{,}5");
  assert.equal(K.show(F("12345.5"), "decimal", { marks: K.marksIn({ de: { decimal: ",", thousands: "" } }, "de") }), "12345,5");
  // A wrong answer is still wrong, and is named the kit's way where the checks are read.
  assert.equal(key({ ...bottles, answer: "7,6" }, COMMA).ok, "The pack states 7.6 but check gives 7.5.");
  // The pack itself is not changed, and a pack that says nothing of its numbers is read as ever.
  const pack = packOf(bottles, COMMA);
  K.checkPack(pack);
  assert.deepEqual([pack.problem[0].answer, pack.problem[0].given.litros], ["7,5", "2,5"]);
  assert.equal(K.plainPack(pack).problem[0].answer, "7.5");
  assert.equal(K.plainPack(K.plainPack(pack)), K.plainPack(pack));
  assert.match(key({ ...bottles, text: "Una botella tiene 2,5 litros. ¿Cuántos litros hay en 3 botellas?", given: undefined, check: 'return F("2.5").mul(3);' }, { langs: ["es"] }).ok, /The pack states 7,5 but check gives/);
  // A check writes its numbers the kit's way, and is told so.
  assert.match(key({ ...bottles, check: 'return F("2,5").mul(3);' }, COMMA).ok, /Cannot make a number from 2,5\. A check writes a decimal with a point, whatever the pack's language: F\("2\.5"\)\./);
});

test("a pack that writes its numbers another way and has not said so is told how to say it", () => {
  const how = (code, table) => new RegExp(" If that is how the pack's language writes its numbers, the pack says so and they are read that way: \\[numbers\\." + code + "\\] with " + table + "\\.$");
  const bottles = { text: { es: "Una botella tiene 2,5 litros. ¿Cuántos litros hay en 3 botellas?" }, answer: "7,5", check: 'return F("2.5").mul(3);' };
  assert.match(run(bottles), how("es", 'decimal = ","'));
  assert.match(run({ text: { es: "Ana da 2.500 pasos cada día. ¿Cuántos pasos da en 5 días?" }, answer: "12.500", check: "return 2500 * 5;" }), how("es", 'decimal = ","'));
  // A given the check hands to F is the problem's own number: the note says where it is written so.
  assert.match(run({ text: { es: "Una botella tiene {given.l} litros. ¿Cuántos litros hay en 3 botellas?" }, given: { l: "2,5" }, answer: "7,5", check: "return F(given.l).mul(3);" }),
    /^check could not be used\. Cannot make a number from 2,5\. A check writes a decimal with a point, whatever the pack's language: F\("2\.5"\)\. The problem's given writes it so\. If that is how the pack's language writes its numbers, the pack says so and they are read that way: \[numbers\.es\] with decimal = ","\.$/);
  // Digits of the language's own, found from the answer itself.
  assert.match(run({ text: { ar: "٣ في ٤" }, answer: "١٢", check: "return 3 * 4;" }), how("ar", 'digits = "٠١٢٣٤٥٦٧٨٩"'));
  assert.match(run({ text: { ar: "١٥ على ٢" }, answer: "٧٫٥", check: "return F(15).div(2);" }), how("ar", 'digits = "٠١٢٣٤٥٦٧٨٩", decimal = "٫" and thousands = "٬"'));
  assert.match(run({ text: { hi: "३ गुणा ४" }, answer: "१२", check: "return 3 * 4;" }), how("hi", 'digits = "०१२३४५६७८९"'));
  // Only where the answer read that way is what the check gives: a wrong answer is only wrong.
  assert.equal(run({ ...bottles, answer: "7,6" }), "The pack states 7,6 but check gives 15/2.");
  assert.equal(run({ text: { ar: "٣ في ٤" }, answer: "١٣", check: "return 3 * 4;" }), "The pack states ١٣ but check gives 12.");
  assert.equal(run({ text: "3 rows of 4.", answer: "13", check: "return 3 * 4;" }), "The pack states 13 but check gives 12.");
  // And not in a pack that has said how: there the answer was read that way already.
  assert.equal(run({ ...bottles, answer: "7,6", numbers: { es: { decimal: "," } } }), "The pack states 7,6 but check gives 15/2.");
});

test("each language of a sheet prints numbers its own way, and the answer is stated the first one's way", () => {
  const both = { langs: ["en", "es"], numbers: { es: { decimal: "," } } };
  const problem = { text: { en: "A bottle holds {given.litres} litres. How many litres are in 3 bottles?", es: "Una botella tiene {given.litres} litros. ¿Cuántos litros hay en 3 botellas?" },
    answer: "7.5", given: { litres: "2.5" }, check: "return F(given.litres).mul(3);", trap: "return F(given.litres).mul(3).mul(10000);" };
  assert.deepEqual([key(problem, both, "en").answer, key(problem, both, "en").trap], ["7.5", "75,000"]);
  assert.deepEqual([key(problem, both, "es").answer, key(problem, both, "es").trap], ["7,5", "75.000"]);
  const side = plain(key(problem, both, "both").html);
  assert.ok(side.includes("A bottle holds 2.5 litres.") && side.includes("Una botella tiene 2,5 litros."));
  assert.ok(side.includes("Answer: 7.5") && side.includes("Respuesta: 7,5"));
});

test("a language with its own digits is read in them and printed in them, numbering and all", () => {
  const arabic = { langs: ["ar"], numbers: { ar: { digits: "٠١٢٣٤٥٦٧٨٩", decimal: "٫", thousands: "٬" } },
    words: { ar: Object.fromEntries(Object.keys(P.WORDS.en).map((word) => [word, word === "grade" ? "الصف {}" : word === "hint" ? "تلميح" : "كلمة"])) },
    example: { answer: "٨", check: "return 5 + 3;", text: { ar: "مع ليلى ٥ أقلام واشترت ٣ أقلام." }, steps: { ar: ["معها ٥ أقلام.", "صار معها {} أقلام."] } } };
  const seats = { text: { ar: "يوجد ٣ صفوف، في كل صف ٤ مقاعد. كم عدد المقاعد؟" }, answer: "١٢", check: "return 3 * 4;", trap: "return 3 + 4;" };
  const made = key(seats, arabic);
  assert.deepEqual([made.ok, made.answer, made.trap], ["ok", "١٢", "٧"]);
  assert.equal(key({ text: { ar: "عدد إذا ضربناه في ٢ كان الناتج ١٥." }, answer: "٧٫٥", check: "return F(15).div(2);" }, arabic).answer, "٧٫٥");
  assert.equal(key({ text: { ar: "في مدرسة ١٬٢٥٠ تلميذًا وفي أخرى ٢٬٧٥٠ تلميذًا." }, answer: "١٬٥٠٠", check: "return 2750 - 1250;" }, arabic).answer, "١٬٥٠٠");
  // The numbers of the problems, of the hints and of a list of steps are in the same digits.
  assert.match(made.html, /<span class="num">١<\/span>/);
  assert.match(made.html, /تلميح ٣<\/b>/);
  assert.match(made.html, /@counter-style kit-digits-ar \{ system: numeric; symbols: "٠" "١" "٢" "٣" "٤" "٥" "٦" "٧" "٨" "٩"; \}/);
  assert.ok(!/[0-9]<\/span><div class="body">/.test(made.html));
  // A number the text does not state is still looked at.
  assert.equal(key({ ...seats, check: "return 3 * 4 + 5 - 5;" }, arabic).ok, "look");
  // Without the table the digits are not numbers, as before.
  assert.match(key(seats, { ...arabic, numbers: undefined }).ok, /The pack states ١٢ but check gives 12\./);
});

test("a language written from right to left is laid out that way, with its math and pictures left to right", () => {
  const arabic = { langs: ["ar"], words: { ar: Object.fromEntries(Object.keys(P.WORDS.en).map((word) => [word, word === "grade" ? "الصف {}" : "كلمة"])) },
    example: { answer: "8", check: "return 5 + 3;", text: { ar: "5 و 3" }, steps: { ar: ["5", "{}"] } } };
  const seats = { text: { ar: "3 صفوف، في كل صف 4 مقاعد." }, answer: "12", check: "return 3 * 4;" };
  const html = sheet(seats, arabic);
  assert.match(html, /<article class="kit-sheet [^"]*" data-kind="worksheet" dir="rtl"/);
  assert.match(html, /<h1 lang="ar" dir="rtl">/);
  assert.match(html, /<p lang="ar" dir="rtl">3 صفوف/);
  assert.match(P.sheetCss(P.themeOf({})), /\.kit-sheet \[dir=rtl\] \.tex, \.kit-sheet\[dir=rtl\] \.tex, \.kit-sheet\[dir=rtl\] svg, \.kit-sheet \[dir=rtl\] svg \{ direction: ltr; unicode-bidi: isolate; \}/);
  // Side by side with English, the sheet runs left to right and the Arabic column right to left.
  const two = { ...arabic, langs: ["en", "ar"], example: { ...arabic.example, text: { en: "5 and 3", ar: "5 و 3" }, steps: { en: ["5", "{}"], ar: ["5", "{}"] } } };
  const side = sheet({ ...seats, text: { en: "3 rows of 4 seats.", ar: "3 صفوف، في كل صف 4 مقاعد." }, hints: { en: ["A.", "B.", "C."], ar: ["أ", "ب", "ج"] }, solution: { en: ["{}"], ar: ["{}"] }, work: { en: "W.", ar: "ع" } }, two, "both");
  assert.ok(!/<article[^>]*dir="rtl"/.test(side));
  assert.match(side, /<p lang="en">3 rows of 4 seats\.<\/p><p lang="ar" dir="rtl">3 صفوف/);
  // A pack says so for a language the kit does not know to run that way, and English never does.
  const own = { langs: ["xx"], words: { xx: { ...arabic.words.ar, direction: "rtl" } }, example: { answer: "8", check: "return 5 + 3;", text: { xx: "5 3" }, steps: { xx: ["5", "{}"] } } };
  assert.match(sheet({ text: { xx: "3 4" }, answer: "12", check: "return 3 * 4;" }, own), /<article[^>]*dir="rtl"/);
  assert.ok(!/dir="rtl"/.test(sheet({ text: "3 rows of 4 seats.", answer: "12", check: "return 3 * 4;" })));
});

/* ---------- the plan page's answer ---------- */

test("the checked answer alone, for a page that sets it into its own words, is typeset when it is math", () => {
  assert.equal(P.answerValue({ answer: "2\\sqrt{3}", show_as: "math" }), '<span class="tex" data-tex="2\\sqrt{3}">2√3</span>');
  assert.equal(P.answerValue({ answer: "7/5", show_as: "mixed" }), '<span class="tex" data-tex="1\\frac{2}{5}">1 2/5</span>');
  assert.equal(P.answerValue({ answer: "$35" }), "$35");
  assert.equal(P.answerValue({ answer: "<b>" , show_as: "text" }), "&lt;b&gt;");
});

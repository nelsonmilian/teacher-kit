// A check that is right is neither refused nor sent back to be looked at. Each rule here lets a right check through,
// and each test also holds what the rule must still stop.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const K = require("../core.js");
const Figures = require("../figures.js");

// One problem through the checker: "ok", "look: " and what is to be looked at again, or its notes.
function run(problem) {
  const result = K.checkProblem({ id: "p", level: "practice", ...problem, text: typeof problem.text === "string" ? { en: problem.text } : problem.text });
  return !result.ok ? result.notes.join(" ") : result.doubts.length ? "look: " + result.doubts.join(" ") : "ok";
}
const value = (code) => { const out = K.runCheck("return " + code + ";", null, null); return out.error ? "ERROR " + out.error : String(out.value); };
const REFUSED = /only writes the answer down/;
const uses = (...numbers) => new RegExp("^look: check uses " + numbers.join(", ") + ", which the problem does not state");

/* ---------- a value at an expression ---------- */

test("a polynomial in one letter takes an expression for its letter: f(a + 1)", () => {
  assert.equal(value('P(1, 3, 0).at(P("a").add(1))'), "a^2 + 5a + 4");
  assert.equal(value('P(1, 3, 0).at({ x: P("a").add(1) })'), "a^2 + 5a + 4");
  assert.equal(value('P(1, 0, -9).div(P(1, 3)).at(P("t").add(3))'), "t");
  assert.equal(value('P(1, 3, 0).at(sin(P("t")))'), "3\\sin t + \\sin^{2} t");
  assert.equal(value('P(1, 3, 0).at(P(1, 1).div(P(1, -1)))'), "\\frac{4x^2 + 2x - 2}{x^2 - 2x + 1}");
  // A number still goes in as a number, and with two letters the kit asks which one.
  assert.equal(value("P(1, 3, 0).at(2)"), "10");
  assert.match(value('P("x").add(P("y")).at(P("a"))'), /^ERROR This has the letters x and y: give each a value/);
  assert.match(value('P("x").div(P("y")).at(P("a"))'), /^ERROR This has the letters x and y: give each a value/);
  assert.equal(run({ text: "For f(x) = x^2 + 3x, write f(a + 1).", show_as: "math", answer: "a^2 + 5a + 4", check: 'return P(1, 3, 0).at(P("a").add(1));' }), "ok");
  assert.match(run({ text: "For f(x) = x^2 + 3x, write f(a + 1).", show_as: "math", answer: "x^2 + 3x", check: 'return P(1, 3, 0).at(P("a").add(1));' }), /The pack states/);
});

/* ---------- what a check writes, read as code ---------- */

test("work done inside a template is work, and the numbers in it are read", () => {
  const sides = { text: "A rectangle is 3 cm by 4 cm. What is its area?", answer: "12 cm²" };
  assert.equal(run({ ...sides, check: "return `${3 * 4} cm²`;" }), "ok");
  assert.match(run({ ...sides, answer: "15 cm²", check: "return `${3 * 5} cm²`;" }), uses(5));
  // A template that works nothing out is the answer written down, with a place in it or without.
  assert.match(run({ ...sides, check: "return `12 cm²`;" }), REFUSED);
  assert.match(run({ ...sides, check: "return `${12} cm²`;" }), REFUSED);
  assert.equal(run({ text: "What is 2 + 3 and then 4 more, in words of your own?", answer: "sum 9", check: "return `sum ${`${2 + 3 + 4}`}`;" }), "ok");
});

test("a power of ten written with e is one number, and the end of a range is the number after the last", () => {
  const root = { text: "What is the square root of 2, to 3 decimal places?", answer: "1.414", show_as: "decimal" };
  const halving = "var low = 1, high = 2; while (high - low > 1e-12) { var mid = (low + high) / 2; if (mid * mid > 2) { high = mid; } else { low = mid; } } return rounded(low, 0.001);";
  assert.equal(run({ ...root, check: halving }), "ok");
  assert.match(run({ ...root, check: halving.replace("1e-12", "3e-12") }), uses("0.000000000003"));
  assert.match(run({ text: "What is ten to the third power?", answer: "1000", check: "return 1e3;" }), REFUSED);
  const cube = { text: "A number cube has faces 1 to 6. What is the chance of rolling an even number?", answer: "1/2" };
  const even = (ends) => "var faces = range(" + ends + "); return F(faces.filter(function (n) { return n % 2 === 0; }).length, faces.length);";
  assert.equal(run({ ...cube, check: even("1, 7") }), "ok");
  assert.match(run({ ...cube, answer: "3/7", check: even("1, 8") }), uses(8));
  assert.equal(run({ text: "Count down from 10 and stop at 5. How many numbers is that?", answer: "6", check: "return range(10, 4, -1).length;" }), "ok");
  // The number is the end of the range and nothing else.
  assert.match(run({ ...cube, answer: "7/2", check: "return F(sum(range(1, 7)), range(1, 7).length).add(7).sub(7);" }), uses(7));
  // How many times a loop turns can be a quantity of the problem, so a count the problem does not state is looked at.
  assert.match(run({ ...root, check: "var x = 1; for (var i = 0; i < 60; i++) { x = (x + 2 / x) / 2; } return rounded(x, 0.001);" }), uses(60));
});

/* ---------- the numbers a problem states ---------- */

test("a percent states its decimal and what an amount grows or shrinks by at that rate", () => {
  assert.equal(run({ text: "A town of 200 people grows by 5% each year. How many people after 3 years, to the nearest whole number?", answer: "232", check: 'return rounded(F(200).mul(F("1.05").pow(3)));' }), "ok");
  assert.equal(run({ text: "A coat costs $80 and is 25% off. What is the sale price?", answer: "$60.00", check: 'return F(80).mul(F("0.75"));' }), "ok");
  assert.equal(run({ text: "What is 15% of 60?", answer: "9", check: 'return F("0.15").mul(60);' }), "ok");
  assert.equal(run({ text: "A price of $40 goes up 12.5%. What is the new price?", answer: "$45.00", check: 'return F(40).mul(F("1.125"));' }), "ok");
  assert.equal(run({ text: "A bank pays 6 percent a year on $250. How much interest in one year?", answer: "$15.00", check: 'return F(250).mul(F("0.06"));' }), "ok");
  assert.equal(run({ text: { es: "Un abrigo cuesta $80 y tiene un 25 por ciento de descuento. ¿Cuál es el precio?" }, answer: "$60.00", check: 'return F(80).mul(F("0.75"));' }), "ok");
  // Another rate is not stated, and a number with no percent sign states no rate.
  assert.match(run({ text: "What is 15% of 60?", answer: "9.6", show_as: "decimal", check: 'return F("0.16").mul(60);' }), uses("0.16"));
  assert.match(run({ text: "There are 15 teams of 60. How many is that?", answer: "9", check: 'return F("0.15").mul(60);' }), uses("0.15"));
  // How many months are in a year is a fact, which the kit looks up or the check marks as known.
  const saved = { text: "$1,000 is saved at 4.5% a year, with interest added each month. How much is there after 2 years, to the nearest cent?", answer: "$1,093.99" };
  assert.match(run({ ...saved, check: 'return rounded(F(1000).mul(F(1).add(F("0.045").div(12)).pow(12 * 2)), 0.01);' }), uses(12));
  assert.equal(run({ ...saved, check: 'var months = Amount(1, "year").to("months"); return rounded(F(1000).mul(F(1).add(F("0.045").div(months)).pow(months * 2)), 0.01);' }), "ok");
});

test("the name of a shape states the number in it, in English and in Spanish", () => {
  assert.equal(run({ text: "How many sides do 4 hexagons have in all?", answer: "24", check: "return 4 * 6;" }), "ok");
  assert.equal(run({ text: "What is the sum of the interior angles of an octagon, in degrees?", answer: "1080", check: "return (8 - 2) * known(180);" }), "ok");
  assert.equal(run({ text: "What is the size of each interior angle of a regular pentagon, in degrees?", answer: "108", check: "return F(5 - 2).mul(known(180)).div(5);" }), "ok");
  assert.equal(run({ text: "A triangle and a quadrilateral: how many sides in all?", answer: "7", check: "return 3 + 4;" }), "ok");
  assert.equal(run({ text: "How many faces do an icosahedron and a dodecahedron have together?", answer: "32", check: "return 20 + 12;" }), "ok");
  assert.equal(run({ text: "A hexagonal prism has two bases. How many edges do the bases have in all?", answer: "12", check: "return 2 * 6;" }), "ok");
  assert.equal(run({ text: { es: "¿Cuántos lados tienen en total un pentágono y dos hexágonos?" }, answer: "17", check: "return 5 + 2 * 6;" }), "ok");
  assert.equal(run({ text: { es: "¿Cuántas caras tiene un octaedro más que un tetraedro?" }, answer: "4", check: "return 8 - 4;" }), "ok");
  // The name states its own number and no other, and a square or a cube states no count: those are looked up.
  assert.match(run({ text: "What is the sum of the interior angles of an octagon, in degrees?", answer: "1260", check: "return (9 - 2) * known(180);" }), uses(9));
  assert.match(run({ text: "A cube has edges of 4 cm. What is the total area of its faces, in square centimetres?", answer: "96", check: "return 6 * 4 * 4;" }), uses(6));
  assert.equal(run({ text: "A cube has edges of 4 cm. What is the total area of its faces, in square centimetres?", answer: "96", check: 'return solid("cube").faces * 4 * 4;' }), "ok");
  assert.match(run({ text: "How many corners do 5 squares have?", answer: "20", check: "return 5 * 4;" }), uses(4));
});

test("a number said in several words is one number, and fraction words go past tenths", () => {
  assert.equal(run({ text: "What is five twelfths plus two twelfths?", answer: "7/12", check: "return F(5, 12).add(F(2, 12));" }), "ok");
  assert.equal(run({ text: "A hall has one hundred twenty seats in 4 equal rows. How many seats are in a row?", answer: "30", check: "return 120 / 4;" }), "ok");
  assert.equal(run({ text: "What is three fifteenths in simplest form?", answer: "1/5", check: "return F(3).div(15);" }), "ok");
  assert.equal(run({ text: "A school has two thousand five hundred students and three hundred leave. How many are left?", answer: "2,200", check: "return 2500 - 300;" }), "ok");
  assert.equal(run({ text: "Write one million two hundred thousand and six divided by 2.", answer: "600,003", check: "return 1200006 / 2;" }), "ok");
  assert.equal(run({ text: "What is seven hundredths plus two twenty-fifths?", answer: "3/20", check: "return F(7, 100).add(F(2, 25));" }), "ok");
  assert.equal(run({ text: { es: "Una escuela tiene dos mil quinientos alumnos y se van trescientos. ¿Cuántos quedan?" }, answer: "2,200", check: "return 2500 - 300;" }), "ok");
  assert.equal(run({ text: { es: "¿Cuánto es cinco doceavos más dos doceavos?" }, answer: "7/12", check: "return F(5, 12).add(F(2, 12));" }), "ok");
  assert.equal(run({ text: { es: "Hay setecientos cuarenta y dos libros en 2 salas iguales. ¿Cuántos hay en cada una?" }, answer: "371", check: "return 742 / 2;" }), "ok");
  assert.equal(run({ text: { es: "¿Cuánto es siete centésimos más tres veinteavos?" }, answer: "11/50", check: "return F(7, 100).add(F(3, 20));" }), "ok");
  // Two numbers side by side stay two numbers: these are a 2 and a 3, not 5 and not 23.
  assert.match(run({ text: "Add two three-digit numbers that are both 100. What is the sum?", answer: "223", check: "return 100 + 100 + 23;" }), uses(23));
  assert.match(run({ text: "There are three and four of them. What is 34 less 4?", answer: "27", check: "return 34 - 7;" }), uses(7));
  assert.match(run({ text: "What is five twelfths plus two twelfths?", answer: "7/13", check: "return F(7, 13);" }), REFUSED);
  assert.match(run({ text: "What is five twelfths plus two twelfths?", answer: "7/13", check: "return F(5, 13).add(F(2, 13));" }), uses(13));
});

test("a number set in type the way a book sets it is read: a raised power, a one-piece fraction, a space in thousands", () => {
  assert.equal(run({ text: "Expand (x + 1)³.", show_as: "math", answer: "x^3 + 3x^2 + 3x + 1", check: 'return P("x").add(1).pow(3);' }), "ok");
  assert.equal(run({ text: "A stadium holds 12 500 people and 500 seats are added. How many does it hold now?", answer: "13,000", check: "return 12500 + 500;" }), "ok");
  assert.equal(run({ text: "A stadium holds 12\u00a0500 people and 500 seats are added. How many does it hold now?", answer: "13 000", check: "return 12500 + 500;" }), "ok");
  assert.equal(run({ text: "A recipe takes 2½ cups of flour. How many cups for 3 batches?", answer: "7½", check: 'return F("2 1/2").mul(3);' }), "ok");
  assert.equal(run({ text: "A recipe takes 2½ cups of flour. How many cups for 3 batches?", answer: "7 ½", check: 'return F("2 1/2").mul(3);' }), "ok");
  assert.equal(run({ text: "What is x¹⁰ when x is 2?", answer: "1024", check: "return Math.pow(2, 10);" }), "ok");
  assert.equal(String(K.parseAnswer("13 000")), "13000");
  assert.equal(String(K.parseAnswer("¾")), "3/4");
  // Another power is not stated, a wrong answer is still wrong, and two numbers apart are not one number.
  assert.match(run({ text: "Expand (x + 1)³.", show_as: "math", answer: "x^4 + 4x^3 + 6x^2 + 4x + 1", check: 'return P("x").add(1).pow(4);' }), uses(4));
  assert.match(run({ text: "A recipe takes 2½ cups of flour. How many cups for 3 batches?", answer: "6½", check: 'return F("2 1/2").mul(3);' }), /The pack states 6 1\/2 but check gives 7 1\/2/);
  assert.match(run({ text: "A stadium holds 12\u00a0500 people. How many is 500 more?", answer: "13,000", check: "return 12500 + 500 + 12 - 12;" }), uses(12));
  assert.equal(K.parseAnswer("12 34"), "12 34");
});

test("a pack in another language gives its own number words, and they are read in its problems", () => {
  const problem = { id: "p1", level: "practice", text: { pt: "Há três caixas com cinco maçãs em cada uma. Quantas maçãs há?" }, answer: "15", check: "return 3 * 5;" };
  const more = { id: "p2", level: "practice", text: { pt: "Há vinte e cinco maçãs em três caixas iguais e sobra uma. Quantas em cada caixa?" }, answer: "8", check: "return (25 - 1) / 3;" };
  const doubts = (pack) => K.checkPack(pack).map((result) => result.doubts.join(" "));
  assert.match(doubts({ problem: [problem] })[0], /^check uses 3, 5, which the problem does not state/);
  const words = { pt: { "três": 3, cinco: 5, "vinte e cinco": 25 } };
  assert.deepEqual(doubts({ number_words: words, problem: [problem, more] }), ["", ""]);
  // A word is read whole, in its own language, and a number no word states is still looked at.
  assert.match(doubts({ number_words: words, problem: [{ ...problem, text: { pt: "Há estrês caixas com cincos. Quantas?" } }] })[0], /^check uses 3, 5,/);
  assert.match(doubts({ number_words: { ht: words.pt }, problem: [problem] })[0], /^check uses 3, 5,/);
  assert.match(doubts({ number_words: words, problem: [{ ...problem, answer: "19", check: "return 3 * 5 + 4;" }] })[0], /^check uses 4,/);
  assert.deepEqual(K.checkPack({ number_words: words, problem: [problem] }).map((result) => result.ok), [true]);
});

/* ---------- an answer that is short text ---------- */

test("text reads the same whatever room its signs have, whichever minus was typed and however a.m. is dotted", () => {
  const expanded = "var n = 325; return (n - n % 100) + \" + \" + (n % 100 - n % 10) + \" + \" + (n % 10);";
  for (const answer of ["300 + 20 + 5", "300+20+5", "300 +20+ 5"]) { assert.equal(run({ text: "Write 325 in expanded form.", answer, check: expanded }), "ok", answer); }
  for (const answer of ["300+2+5", "30 0+20+5", "300+20+5+0", "300 20 5"]) { assert.match(run({ text: "Write 325 in expanded form.", answer, check: expanded }), /The pack states/, answer); }
  assert.equal(run({ text: "Put 15, 7 and 12 in order from least to greatest.", answer: "7,12,15", check: "return [15, 7, 12].sort(function (a, b) { return a - b; }).join(\", \");" }), "ok");
  assert.match(run({ text: "Put 15, 7 and 12 in order from least to greatest.", answer: "7,15,12", check: "return [15, 7, 12].sort(function (a, b) { return a - b; }).join(\", \");" }), /The pack states/);
  assert.equal(run({ text: "Write a subtraction sentence for 8 take away 3.", answer: "8 − 3 = 5", check: "return 8 + \" - \" + 3 + \" = \" + (8 - 3);" }), "ok");
  const time = 'var minutes = 8 * Amount(1, "hour").to("minutes") - 15; return Math.floor(minutes / Amount(1, "hour").to("minutes")) + ":" + (minutes % Amount(1, "hour").to("minutes")) + " AM";';
  for (const answer of ["7:45 a.m.", "7:45 AM", "7:45am", "7:45 A.M."]) { assert.equal(run({ text: "School starts 15 minutes before 8:00 in the morning. What time is that?", answer, check: time }), "ok", answer); }
  for (const answer of ["7:45 p.m.", "7:54 a.m.", "7:45"]) { assert.match(run({ text: "School starts 15 minutes before 8:00 in the morning. What time is that?", answer, check: time }), /The pack states/, answer); }
  // Words keep their letters and the room between them.
  assert.match(run({ text: "Is 7 odd or even?", answer: "o d d", check: "return 7 % 2 ? 'odd' : 'even';" }), /The pack states/);
});

/* ---------- the problem's own number in another form ---------- */

test("a check may hand back the one number its problem states, where the answer is that number in another form", () => {
  assert.equal(run({ text: "Write 5/8 as a decimal.", answer: "0.625", show_as: "decimal", check: "return F(5, 8);" }), "ok");
  assert.equal(run({ text: "Write 6/8 in simplest form.", answer: "3/4", check: "return F(6, 8);" }), "ok");
  assert.equal(run({ text: "Write 7/4 as a mixed number.", answer: "1 3/4", show_as: "mixed", check: "return F(7, 4);" }), "ok");
  assert.equal(run({ text: "Write 0.35 as a fraction in simplest form.", answer: "7/20", show_as: "fraction", check: 'return F("0.35");' }), "ok");
  assert.equal(run({ text: "Write 3/5 as a percent.", answer: "60%", show_as: "percent", check: "return F(3, 5);" }), "ok");
  assert.equal(run({ text: "Write 1 3/4 as an improper fraction.", answer: "7/4", show_as: "fraction", check: 'return F("1 3/4");' }), "ok");
  assert.equal(run({ text: "Write −0.35 as a fraction in simplest form.", answer: "-7/20", show_as: "fraction", check: 'return F("-0.35");' }), "ok");
  assert.equal(run({ text: "A recipe takes 3/4 cup of milk. Write 3/4 as a decimal.", answer: "0.75", show_as: "decimal", check: "return F(3, 4);" }), "ok");
  assert.equal(run({ text: { en: "Write 5/8 as a decimal.", es: "Escribe 5/8 como decimal." }, answer: "0.625", show_as: "decimal", check: "return F(5, 8);" }), "ok");
  // The answer is still checked against the number.
  assert.match(run({ text: "Write 5/8 as a decimal.", answer: "0.58", show_as: "decimal", check: "return F(5, 8);" }), /The pack states 0\.58 but check gives 0\.625/);
  // It is the answer written down where it is written as the answer is, where the problem does not state it, and
  // where the problem states another number, so there is something to choose or to work out.
  assert.match(run({ text: "Write 7/5 as a fraction.", answer: "7/5", check: "return F(7, 5);" }), REFUSED);
  assert.match(run({ text: "What is 1/8 + 4/8 as a decimal?", answer: "0.625", show_as: "decimal", check: "return F(5, 8);" }), REFUSED);
  assert.match(run({ text: "Which is larger, 0.35 or 0.4? Write it as a fraction.", answer: "2/5", show_as: "fraction", check: 'return F("0.4");' }), REFUSED);
  assert.match(run({ text: "Write 15/8 as a decimal.", answer: "0.625", show_as: "decimal", check: "return F(5, 8);" }), REFUSED);
  assert.match(run({ text: { en: "Write 5/8 as a decimal.", es: "Escribe 5/8 como decimal con 3 cifras." }, answer: "0.625", show_as: "decimal", check: "return F(5, 8);" }), REFUSED);
  assert.match(run({ answer: "0.625", show_as: "decimal", check: "return F(5, 8);" }), REFUSED);
});

/* ---------- a list in an order ---------- */

test("a list is in the order its check builds it, so a trap in another order is another answer, and one that turns a list in no order is told so", () => {
  const order = { text: "Order 0.45, 0.5 and 0.405 from least to greatest.", show_as: "decimal" };
  const sorted = (way, wrap) => "return " + wrap + "([F(\"0.45\"), F(\"0.5\"), F(\"0.405\")].sort(function (a, b) { return " + way + "; }));";
  const plain = K.checkProblem({ id: "p", level: "practice", ...order, text: { en: order.text }, answer: "0.405, 0.45, 0.5", check: sorted("a.cmp(b)", ""), trap: sorted("b.cmp(a)", "") });
  assert.deepEqual([plain.ok, plain.notes, plain.trap], [true, [], "0.5, 0.45, 0.405"]);
  assert.match(run({ ...order, answer: "0.5, 0.45, 0.405", check: sorted("a.cmp(b)", "") }), /^The pack states 0\.5, 0\.45, 0\.405 and check gives 0\.405, 0\.45, 0\.5: the same answers in another order\./);
  const told = run({ ...order, answer: "0.405, 0.45, 0.5", check: sorted("a.cmp(b)", "AnyOrder"), trap: sorted("b.cmp(a)", "AnyOrder") });
  assert.match(told, /^The trap gives the same list as the answer in another order, 1\/2, 9\/20, 81\/200, and it is a list whose order does not count\. Where the order is the answer, check and trap each return a plain list, \[a, b\]/);
  const result = K.checkProblem({ id: "p", level: "practice", ...order, text: { en: order.text }, answer: "0.405, 0.45, 0.5", check: sorted("a.cmp(b)", "Ordered"), trap: sorted("b.cmp(a)", "Ordered") });
  assert.deepEqual([result.ok, result.notes], [true, []]);
  assert.match(run({ ...order, answer: "0.5, 0.45, 0.405", check: sorted("a.cmp(b)", "Ordered") }), /The pack states 0\.5, 0\.45, 0\.405/);
  // A trap that gives the very answer is told what it was always told.
  assert.match(run({ ...order, answer: "0.405, 0.45, 0.5", check: sorted("a.cmp(b)", ""), trap: sorted("a.cmp(b) + 0", "") }), /^The trap gives the right answer/);
  assert.match(run({ ...order, answer: "0.405, 0.45, 0.5", check: sorted("a.cmp(b)", "Ordered"), trap: sorted("a.cmp(b) + 0", "Ordered") }), /^The trap gives the right answer/);
});

/* ---------- facts the kit owns ---------- */

test("a fact a problem takes as known is looked up in the kit: the sides of a shape, the parts of a solid, a coin", () => {
  assert.equal(run({ text: "How many sides does a hexagon have?", answer: "6", check: 'return sides("hexagon");' }), "ok");
  assert.equal(run({ text: "How many faces does a cube have?", answer: "6", check: 'return solid("cube").faces;' }), "ok");
  assert.equal(run({ text: "How many cents is a dime worth?", answer: "10", check: 'return coin("dime");' }), "ok");
  assert.equal(run({ text: "How many days are in a week?", answer: "7", check: 'return Amount(1, "week").to("days");' }), "ok");
  assert.equal(run({ text: "Mia has 2 dimes and 3 nickels. How many cents does she have?", answer: "35", check: 'return 2 * coin("dime") + 3 * coin("nickel");' }), "ok");
  assert.equal(run({ text: "What is a shape with 5 sides called?", answer: "pentagon", check: "return polygon(5);" }), "ok");
  assert.equal(run({ text: { es: "¿Cómo se llama una figura de 8 lados?" }, answer: "octágono", check: 'return polygon(8, "es");' }), "ok");
  // The fact is checked, and known( ) alone is still an answer written down.
  assert.match(run({ text: "How many sides does a hexagon have?", answer: "5", check: 'return sides("hexagon");' }), /The pack states 5 but check gives 6/);
  assert.match(run({ text: "How many sides does a hexagon have?", answer: "6", check: "return known(6);" }), /only writes the answer down.*A fact the kit knows is looked up, and so is checked: sides\("hexagon"\)/);
  assert.doesNotMatch(run({ text: "How many sides does a hexagon have?", answer: "6", check: "return 6;" }), /A fact the kit knows/);
  // A picture of coins is added up from what each coin is worth, and the kit draws each coin with that value on it.
  const coins = ["quarter", "dime", "nickel", "penny"];
  assert.equal(run({ text: "How many cents are these coins worth?", answer: "41", figure: { money: coins }, check: "return sum(figure.money.map(function (name) { return coin(name); }));" }), "ok");
  for (const name of coins) { assert.ok(Figures.draw({ money: [name] }).html.includes(">" + value('coin("' + name + '")') + "¢<"), name); }
  assert.deepEqual(Figures.COINS.map((name) => [name, Number(value('coin("' + name + '")'))]), [["penny", 1], ["nickel", 5], ["dime", 10], ["quarter", 25], ["half dollar", 50], ["dollar coin", 100]]);
});

test("an answer stated with its letter against a number worked out is told how to state it", () => {
  const solve = { text: "Solve x + 3 = 8." };
  assert.equal(run({ ...solve, answer: "x = 5", check: "return 8 - 3;" }),
    'The pack states x = 5 but check gives 5. The value is the same. For the key to print the letter with it, check returns Equation(P("x"), value). For the number alone, state answer = "5".');
  assert.equal(run({ ...solve, answer: "x = 5", check: 'return Equation(P("x"), 8 - 3);' }), "ok");
  assert.equal(run({ ...solve, answer: "5", check: "return 8 - 3;" }), "ok");
  // A value that is not the same is only wrong.
  assert.equal(run({ ...solve, answer: "x = 6", check: "return 8 - 3;" }), "The pack states x = 6 but check gives 5.");
  assert.equal(run({ text: "Write 3 + 2 = 5 another way.", answer: "5 = 3 + 2", check: "return 3 + 2;" }), "The pack states 5 = 3 + 2 but check gives 5.");
});

test("the tables of facts: shapes, solids and coins, by name in English and in Spanish", () => {
  const all = (code) => { const out = K.runCheck("return " + code + ";", null, null); return out.error ? out : { value: Number(out.value) }; };
  assert.deepEqual(["triangle", "square", "rectangle", "rhombus", "trapezoid", "pentagon", "hexagon", "heptagon", "octagon", "nonagon", "decagon", "dodecagon", "circle"].map((name) => all('sides("' + name + '")').value),
    [3, 4, 4, 4, 4, 5, 6, 7, 8, 9, 10, 12, 0]);
  assert.deepEqual(["triángulo", "cuadrado", "rectángulo", "pentágono", "hexágono", "octágono", "octógono", "círculo"].map((name) => all('sides("' + name + '")').value), [3, 4, 4, 5, 6, 8, 8, 0]);
  assert.deepEqual(["Hexagon", "hexagons", " Triangles ", "triángulos"].map((name) => all('sides("' + name + '")').value), [6, 6, 3, 3]);
  assert.deepEqual([3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((n) => all("sides(polygon(" + n + "))").value), [3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  assert.deepEqual([3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((n) => all('sides(polygon(' + n + ', "es"))').value), [3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  // Every solid with flat faces keeps Euler's rule: faces + vertices is edges + 2.
  for (const name of ["cube", "rectangular prism", "tetrahedron", "octahedron", "dodecahedron", "icosahedron", "triangular prism", "pentagonal prism", "hexagonal prism", "octagonal prism",
    "triangular pyramid", "square pyramid", "pentagonal pyramid", "hexagonal pyramid", "octagonal pyramid", "cubo", "prisma rectangular", "prisma triangular", "pirámide cuadrada", "pirámide hexagonal"]) {
    const parts = ["faces", "edges", "vertices", "flat", "curved"].map((part) => all('solid("' + name + '").' + part).value);
    assert.equal(parts[0] + parts[2], parts[1] + 2, name);
    assert.deepEqual([parts[3], parts[4]], [parts[0], 0], name);
  }
  assert.deepEqual(["faces", "edges", "vertices"].map((part) => all('solid("cube").' + part).value), [6, 12, 8]);
  assert.deepEqual(["faces", "edges", "vertices"].map((part) => all('solid("triangular prism").' + part).value), [5, 9, 6]);
  assert.deepEqual(["faces", "edges", "vertices"].map((part) => all('solid("square pyramid").' + part).value), [5, 8, 5]);
  assert.deepEqual(["faces", "edges", "vertices"].map((part) => all('solid("icosahedron").' + part).value), [20, 30, 12]);
  // A solid with a curved surface has flat faces and a curved one. Books count its faces and edges in different ways.
  assert.deepEqual(["cylinder", "cone", "sphere", "cilindro", "cono", "esfera"].map((name) => all('solid("' + name + '").flat').value), [2, 1, 0, 2, 1, 0]);
  // What rolls is what has a curved surface.
  assert.equal(value('["cube", "cone", "square pyramid", "sphere", "cylinder"].filter(function (name) { return solid(name).rolls; }).join(" ")'), "cone sphere cylinder");
  assert.equal(all('solid("cone").curved').value, 1);
  assert.match(all('solid("cylinder").faces').error, /Books do not agree on the faces of a cylinder\. solid\("cylinder"\)\.flat is how many flat faces it has, 2/);
  assert.match(all('solid("cone").edges').error, /Books do not agree on the edges of a cone/);
  assert.deepEqual(["penny", "nickel", "dime", "quarter", "half dollar", "dollar", "pennies", "Dimes", "quarters"].map((name) => all('coin("' + name + '")').value), [1, 5, 10, 25, 50, 100, 1, 10, 25]);
  // A name the kit does not know is refused with the names it does, and so is no name.
  assert.match(all('sides("blob")').error, /^sides does not know "blob"\. It knows: square, rectangle/);
  assert.match(all('solid("donut")').error, /^solid does not know "donut"\. It knows: cube, cubo/);
  assert.match(all('coin("euro")').error, /^coin does not know "euro"\. It knows: penny, nickel, dime, quarter/);
  assert.match(all("sides(6)").error, /^sides takes a name in quotes, as sides\("hexagon"\)/);
  assert.match(all("polygon(2)").error, /^polygon takes a number of sides from 3 to 12/);
  assert.match(all('polygon(5, "pt")').error, /^polygon gives a name in "en" or "es"/);
});

/* ---------- rounding by figures, and a very small step ---------- */

test("significant(value, figures) rounds to that many figures, exactly, and a step as small as you like rounds", () => {
  assert.equal(value("significant(F(1, 13983816), 3)"), "143/2000000000");
  assert.equal(K.show(K.runCheck("return significant(F(1, 13983816), 3);", null, null).value, "scientific"), "7.15 × 10^-8");
  assert.equal(value("significant(299792458, 2)"), "300000000");
  assert.equal(value("significant(0.000123456, 3)"), "123/1000000");
  assert.equal(value("significant(root(2).mul(1000), 3)"), "1410");
  assert.equal(value("significant(PI, 5)"), "3927/1250");
  // Rounding up into the next power of ten keeps the count of figures right.
  assert.equal(value("significant(9.996, 3)"), "10");
  assert.equal(value('significant(F("0.09996"), 3)'), "1/10");
  assert.equal(value('significant(F("0.0995"), 2)'), "1/10");
  assert.equal(value("significant(F(5), 3)"), "5");
  assert.equal(value("significant(-1234.5, 2)"), "-1200");
  assert.equal(value('significant(1234.5, 2, "up")'), "1300");
  assert.equal(value('significant(1234.5, 2, "down")'), "1200");
  assert.equal(value("significant(F(125), 2)"), "130");
  assert.equal(value("significant(0, 3)"), "0");
  assert.equal(value("significant(F(10).pow(30).add(1), 1)"), "1000000000000000000000000000000");
  assert.equal(value("significant(F(1, F(10).pow(30).n), 1)"), "1/1000000000000000000000000000000");
  assert.match(value("significant(12, 0)"), /^ERROR significant takes how many figures to keep/);
  assert.match(value("significant(12, 2.5)"), /^ERROR significant takes how many figures to keep/);
  assert.match(value("significant(12)"), /^ERROR significant takes how many figures to keep/);
  assert.equal(run({ text: "The chance of 6 numbers out of 49 is 1 in 13,983,816. Write it as a decimal to 3 significant figures.", answer: "0.0000000715", show_as: "decimal",
    check: "return significant(F(1, 13983816), 3);" }), "ok");
  for (const step of ["1e-10", "0.0000000001", "Math.pow(10, -10)", "F(10).pow(-10)"]) { assert.equal(value("rounded(F(1, 13983816), " + step + ")"), "143/2000000000", step); }
  assert.equal(value("log(1e-7, 10)"), "-7");
});

/* ---------- math a check builds as text ---------- */

test("math a check builds as text matches the answer however its LaTeX is spaced or spelled", () => {
  const circle = { text: "Write the equation of the circle with centre (3, -2) and radius 5.", show_as: "math",
    check: 'var h = 3, k = -2, r = 5; return "(x - " + h + ")^2 + (y + " + (-k) + ")^2 = " + r * r;' };
  for (const answer of ["(x - 3)^2 + (y + 2)^2 = 25", "(x-3)^2+(y+2)^2=25", "\\left(x-3\\right)^2+\\left(y+2\\right)^2=25"]) { assert.equal(run({ ...circle, answer }), "ok", answer); }
  assert.match(run({ ...circle, answer: "(x-3)^2+(y-2)^2=25" }), /The pack states/);
  const limit = { text: "As x grows, what does 6/(2x) + 3 go to? Write it with an arrow.", show_as: "math", check: 'return "f(x) \\\\to " + (6 / 2);' };
  for (const answer of ["f(x) \\to 3", "f(x) \\rightarrow 3", "f(x)\\to 3"]) { assert.equal(run({ ...limit, answer }), "ok", answer); }
  const half = { text: "Write 6 over 4 as a fraction of x.", show_as: "math", check: 'return "\\\\frac{" + 6 / 2 + "x}{" + 4 / 2 + "}";' };
  for (const answer of ["\\frac{3x}{2}", "\\dfrac{3x}{2}", "\\frac{3x}{2} "]) { assert.equal(run({ ...half, answer }), "ok", answer); }
  const least = { text: "Solve 2x \\ge 10 and write it with the sign.", show_as: "math", check: 'return "x " + (2 > 0 ? "\\\\ge " : "\\\\le ") + 10 / 2;' };
  for (const answer of ["x \\ge 5", "x \\geq 5", "x\\ge5"]) { assert.equal(run({ ...least, answer }), "ok", answer); }
  assert.match(run({ ...least, answer: "x \\le 5" }), /The pack states/);
  // A number stated as a LaTeX fraction is read as the number, in every form.
  for (const show_as of [undefined, "math", "fraction", "mixed"]) {
    assert.equal(run({ text: "A car goes 28 miles in 3 hours. How many miles in one hour?", answer: "\\frac{28}{3}", ...(show_as ? { show_as } : {}), check: "return F(28).div(3);" }), "ok", String(show_as));
  }
  assert.equal(run({ text: "Write 3/4 and 1/2.", answer: "\\dfrac{3}{4}, \\frac{1}{2}", check: "return [F(3).div(4), F(1).div(2)];" }), "ok");
  assert.match(run({ text: "A car goes 28 miles in 3 hours. How many miles in one hour?", answer: "\\frac{28}{5}", check: "return F(28).div(3);" }), /The pack states/);
});

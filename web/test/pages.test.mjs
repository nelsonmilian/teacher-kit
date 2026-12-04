// A confirmed pack becomes a worksheet and an answer key, drawn in the pack's theme.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
require("../core.js"); require("../themes.js");
const P = require("../pages.js");

const EXAMPLE = {
  answer: "1", unit: { en: "mile", es: "milla" }, check: "return F(2, 5).add(F(3, 5));",
  text: { en: "Ana walked 2/5 of a mile, then 3/5 of a mile. How far in all?", es: "Ana caminó 2/5 de milla y luego 3/5. ¿Cuánto en total?" },
  steps: { en: ["Both are fifths, so count the fifths: 2 + 3 = 5 fifths.", "5 fifths make one whole."],
           es: ["Los dos son quintos: 2 + 3 = 5 quintos.", "5 quintos forman un entero."] }
};
const PACK = {
  grade: 4, benchmarks: ["MA.4.FR.2.2"], example: EXAMPLE, langs: ["en", "es"],
  title: { en: "Adding fifths", es: "Sumar quintos" },
  focus: { en: "Adds the denominators too.", es: "Suma tambien los denominadores." },
  problem: [
    { id: "p1", level: "practice", answer: "7/5", show_as: "mixed", check: "return F(3,5).add(F(4,5));",
      unit: { en: "miles", es: "millas" }, work: { en: "Draw both distances on one bar of fifths.", es: "Dibuja las dos distancias en una barra de quintos." },
      text: { en: "Maya ran 3/5 of a mile, then 4/5 of a mile. How far in all? <b>", es: "Maya corrio 3/5 de milla y luego 4/5. Cuanto en total?" },
      hints: { en: ["First hint.", "Second hint.", "Third hint."], es: ["Primera pista.", "Segunda pista.", "Tercera pista."] },
      solution: { en: ["3 fifths and 4 fifths are 7 fifths.", "7 fifths is 1 whole and 2 fifths: {} miles."],
                  es: ["3 quintos y 4 quintos son 7 quintos.", "7 quintos es 1 entero y 2 quintos: {} millas."] } },

    { id: "p2", level: "challenge", answer: "777", check: "return 7 * 111;", cross_check: "return 700 + 70 + 7;",
      work: { en: "Break 111 into 100 + 10 + 1.", es: "Separa 111 en 100 + 10 + 1." },
      text: { en: "What is seven times one hundred eleven?", es: "Cuanto es siete por ciento once?" },
      hints: { en: ["A.", "B.", "C."], es: ["A.", "B.", "C."] },
      solution: { en: ["7 hundreds, 7 tens and 7 ones make {}."], es: ["7 centenas, 7 decenas y 7 unidades forman {}."] } }
  ]
};
const sheet = (lang = "en", pack = PACK) => P.worksheet(pack, lang);
const key = (lang = "en", pack = PACK) => P.answerKey(pack, lang);
const tex = (source) => 'data-tex="' + source.replace(/&/g, "&amp;").replace(/"/g, "&quot;") + '"';

test("a fraction in the text becomes LaTeX for the page to typeset", () => assert.ok(sheet().includes(tex("\\frac{3}{5}"))));
test("text from the pack cannot inject HTML", () => assert.ok(sheet().includes("&lt;b&gt;") && !sheet().includes(" <b>")));
test("the worksheet has the problems but no answers, hints or focus", () => {
  const page = sheet();
  assert.ok(page.includes("seven times one hundred eleven"));
  for (const hidden of ["777", "First hint.", "Adds the denominators"]) assert.ok(!page.includes(hidden), hidden);
});
test("the key shows the answer in the form asked for, with its unit", () => {
  const page = key();
  assert.ok(page.includes(tex("1\\frac{2}{5}") ) && page.includes("miles"));
  assert.ok(page.includes("777"));
});
test("the key has all three hints and the gap the pack targets", () => {
  const page = key();
  for (const text of ["First hint.", "Second hint.", "Third hint.", "Adds the denominators too."]) assert.ok(page.includes(text), text);
});
test("the key names the benchmarks and says what was checked by a program", () => {
  const page = key();
  assert.ok(page.includes("MA.4.FR.2.2") && page.includes("worked out by a program"));
});
test("Spanish pages use the Spanish text", () => {
  const page = sheet("es");
  assert.ok(page.includes("Sumar quintos") && page.includes("Maya corrio") && !page.includes("Maya ran"));
  assert.ok(key("es").includes("millas"));
});
test("side-by-side pages carry both languages", () => {
  const page = sheet("both");
  assert.ok(page.includes("Maya ran") && page.includes("Maya corrio"));
});
test("a pack with no theme is drawn in the classic look", () => assert.ok(sheet().includes("theme-classic") && sheet().includes("Practice")));
test("football level names appear, in Spanish on Spanish pages", () => {
  const pack = { ...PACK, theme: "football" };
  assert.ok(sheet("en", pack).includes("Warm-up") && sheet("en", pack).includes("Overtime"));
  assert.ok(sheet("es", pack).includes("Tiempo extra"));
});
test("the worksheet answer line carries the unit", () => assert.ok(sheet().includes("miles")));
test("the worksheet has a score box out of the number of problems", () => assert.ok(sheet().includes("/ 2")));
test("the key lists every answer at a glance, in order", () => {
  const glance = key().split('class="glance"')[1].split("</section>")[0];
  const first = glance.indexOf(tex("1\\frac{2}{5}")), second = glance.indexOf("777");
  assert.ok(first >= 0 && second > first);
});
test("challenge problems get more room to work than practice", () => {
  const page = sheet();
  assert.ok(page.includes("--space: 1.5in") && page.includes("--space: 2.5in"));
});
test("the sheet styles print their colours and fit letter paper", () => {
  const css = P.sheetCss(P.themeOf(PACK));
  assert.ok(css.includes("print-color-adjust: exact") && css.includes("size: letter"));
});
test("a theme's own colour reaches the page", () =>
  assert.ok(P.sheetCss(P.themeOf({ ...PACK, theme: { base: "classic", accent: "#AA3300" } })).includes("#AA3300")));
test("a problem with no text in the language asked for is refused", () => {
  const pack = { ...PACK, problem: [{ ...PACK.problem[1], text: { en: "Only English" } }] };
  assert.throws(() => sheet("es", pack), /p2/);
});

test("a plain number on the key stays plain text; only real math is typeset", () => {
  const page = key();
  const glance = page.split('class="glance"')[1].split("</section>")[0];
  assert.ok(glance.includes("777") && !glance.includes(tex("777")));
  assert.ok(glance.includes(tex("1\\frac{2}{5}")));
});
test("a word answer stays plain text", () => {
  const pack = { ...PACK, problem: [{ ...PACK.problem[1], answer: "Lila", check: 'return "Li" + "la";' }] };
  assert.ok(!P.answerKey(pack, "en").includes(tex("\\text{Lila}")));
});


test("the worksheet opens with a worked example: the problem, every step, and its answer", () => {
  const page = sheet();
  const example = page.split('class="example"')[1].split("</section>")[0];
  assert.ok(example.includes("Here's how"));
  assert.ok(example.includes("Ana walked") && example.includes("count the fifths") && example.includes("5 fifths make one whole"));
  assert.ok(example.includes("1 mile"));
});
test("the worked example is in Spanish on Spanish pages", () => {
  const example = sheet("es").split('class="example"')[1].split("</section>")[0];
  assert.ok(example.includes("Así se hace") && example.includes("Los dos son quintos") && example.includes("milla"));
});
test("every problem on the worksheet says what work to show", () => {
  const page = sheet();
  assert.ok(page.includes("Show your work:") && page.includes("Draw both distances on one bar of fifths.") && page.includes("Break 111 into"));
});
test("the key repeats what work was asked for", () => assert.ok(key().includes("Draw both distances on one bar of fifths.")));
test("a pack with no worked example is refused", () => {
  const pack = { ...PACK, example: undefined };
  assert.throws(() => sheet("en", pack), /worked example/);
});
test("a problem that does not say what work to show is refused", () => {
  const pack = { ...PACK, problem: [{ ...PACK.problem[1], work: undefined }] };
  assert.throws(() => sheet("en", pack), /p2.*work/);
});

test("high school content (Florida's grade code 912) is called high school, not grade 912", () => {
  const high = Object.assign({}, PACK, { grade: 912 });
  assert.match(sheet("en", high), /High school content/);
  assert.doesNotMatch(sheet("en", high), /912/);
  assert.match(sheet("es", high), /bachillerato/);
  assert.equal(P.gradeName("en", 912), "High school content");
  assert.equal(P.gradeName("en", 5), "Grade 5 content");
});

test("kindergarten content (Florida's MA.K) is called kindergarten, not grade K", () => {
  const kinder = Object.assign({}, PACK, { grade: "K" });
  assert.match(sheet("en", kinder), /Kindergarten content/);
  assert.doesNotMatch(sheet("en", kinder), /Grade K/);
  assert.match(sheet("es", kinder), /Contenido de kínder/);
  assert.equal(P.gradeName("en", "K"), "Kindergarten content");
  assert.equal(P.gradeName("en", "k"), "Kindergarten content");
  assert.equal(P.gradeName("en", 0), "Kindergarten content");   // the reference numbers kindergarten 0
  assert.equal(P.gradeName("en", 1), "Grade 1 content");
});


// ---------- any language the students read, one or two of them ----------

const only = (pack, l) => JSON.parse(JSON.stringify(pack, (k, v) =>
  (v && typeof v === "object" && !Array.isArray(v) && "en" in v && "es" in v) ? { [l]: v[l] } : v));
const ENGLISH = { ...only(PACK, "en"), langs: ["en"] };
const HT_WORDS = {
  language: "Kreyòl ayisyen", worksheet: "Fèy egzèsis", key: "Repons yo", name: "Non", date: "Dat", answer: "Repons", hint: "Endis",
  gap: "Sa fèy sa a travay", grade: "Kontni klas {}", highSchool: "Kontni lekòl segondè", benchmarks: "Referans B.E.S.T. Florid",
  solution: "Yon fason pou rezoud li", glance: "Repons yo an rezime", example: "Men kijan", showWork: "Montre travay ou:",
  directions: "Montre travay ou nan griy ki anba chak pwoblèm.", confirmed: "Yon pwogram verifye chak repons.",
  practice: "Pratik", stretch: "Yon ti pa anplis", challenge: "Defi", score: "Pwen", theme: "Klasik", trap: "Ak erè a"
};
// The same pack with Haitian Creole in place of Spanish (the words here are for the test, not for a classroom).
const HAITIAN = JSON.parse(JSON.stringify(PACK, (k, v) =>
  (v && typeof v === "object" && !Array.isArray(v) && "en" in v && "es" in v) ? { en: v.en, ht: Array.isArray(v.es) ? v.es.map((x) => "ht " + x) : "ht " + v.es } : v));
HAITIAN.langs = ["en", "ht"]; HAITIAN.words = { ht: HT_WORDS };

test("a pack in English alone makes English pages and refuses a language it does not have", () => {
  assert.ok(sheet("en", ENGLISH).includes("Maya ran"));
  assert.throws(() => sheet("es", ENGLISH), /es.*not one of this pack's languages|this pack is in en/i);
  assert.throws(() => sheet("both", ENGLISH), /two languages/);
});
test("a pack with no langs is taken to be English alone", () => {
  const { langs, ...bare } = ENGLISH;
  assert.deepEqual(P.languages(bare), ["en"]);
});
test("a language the kit does not ship prints the pack's own words for it", () => {
  const page = sheet("ht", HAITIAN);
  for (const word of ["Non", "Dat", "Men kijan", "Montre travay ou:", "Pratik", "Defi", "Pwen", "Kontni klas 4", "ht Maya corrio"]) {
    assert.ok(page.includes(word), word);
  }
  assert.ok(!page.includes("Maya ran") && !page.includes("Name"));
  assert.ok(key("ht", HAITIAN).includes("Endis 1") && key("ht", HAITIAN).includes("Klasik"));
});
test("two languages side by side put the second one beside the first", () => {
  const page = sheet("both", HAITIAN);
  assert.ok(page.includes("Maya ran") && page.includes("ht Maya corrio") && page.includes('lang="ht"'));
  assert.ok(page.includes("Name / Non"));
});
test("a language with no words from the kit or the pack is refused, naming what is missing", () => {
  const pack = { ...HAITIAN, words: { ht: { ...HT_WORDS, showWork: undefined } } };
  assert.throws(() => sheet("ht", pack), /ht.*showWork/);
});
test("a kindergarten pack in another language gives the word for kindergarten, and no other pack needs it", () => {
  const kinder = { ...HAITIAN, grade: "K" };
  assert.throws(() => sheet("ht", kinder), /ht.*kindergarten/);
  const page = sheet("ht", { ...kinder, words: { ht: { ...HT_WORDS, kindergarten: "Kontni jadendanfan" } } });
  assert.ok(page.includes("Kontni jadendanfan") && !page.includes("Kontni klas"));
  assert.ok(sheet("ht", HAITIAN).includes("Kontni klas 4"));
});
test("each language has a name for its button", () => {
  assert.equal(P.languageName(HAITIAN, "ht"), "Kreyòl ayisyen");
  assert.equal(P.languageName(PACK, "es"), "Español");
  assert.equal(P.languageName(PACK, "en"), "English");
});
test("the theme's own level names win over the plain ones, in every language the theme gives", () => {
  const pack = { ...HAITIAN, theme: "football" };
  assert.ok(sheet("en", pack).includes("Warm-up"));
  assert.ok(sheet("ht", pack).includes("Pratik"));     // football has no Haitian names, so the pack's own words
});

test("the key says what answer the gap gives, from the checked trap, and the worksheet never does", () => {
  const traps = { p1: "7/10" };
  const shown = P.answerKey(PACK, "en", traps);
  assert.match(shown, /The gap gives/);
  assert.ok(shown.includes(tex("\\frac{7}{10}")), "the trap answer is typeset like an answer");
  assert.equal(shown.match(/The gap gives/g).length, 1, "only the problem that has a trap");
  assert.match(P.answerKey(PACK, "es", traps), /El error da/);
  assert.ok(!P.worksheet(PACK, "en").includes("The gap gives"));
  assert.ok(!key("en").includes("The gap gives"), "no traps given, none printed");
});

test("a trap answer keeps the problem's form on the key: a mixed number stays mixed", () => {
  const shown = P.answerKey(PACK, "en", { p1: "1 3/4" });   // p1 is shown_as mixed
  assert.ok(shown.includes(tex("1\\frac{3}{4}")), "1 3/4, not 7/4");
});

/* ---------- pictures of boxes ---------- */

// The same pack, with a box on the first problem (and on the worked example, if given).
const boxed = (figure, exampleFigure) => ({ ...PACK, example: exampleFigure ? { ...EXAMPLE, figure: exampleFigure } : EXAMPLE,
  problem: [{ ...PACK.problem[0], figure }, PACK.problem[1]] });
const drawings = (page) => page.match(/<svg class="box-figure"[\s\S]*?<\/svg>/g) || [];
const labels = (svg) => [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]).sort();
const unitLines = (svg) => (svg.match(/class="unit"/g) || []).length;

test("a pack with no box draws none", () => assert.deepEqual(drawings(sheet()), []));

test("a problem's box is drawn beside its work space, with its three edges labelled", () => {
  const page = sheet("en", boxed({ box: [5, 2, 3] }));
  const [svg] = drawings(page);
  assert.deepEqual(labels(svg), ["2", "3", "5"]);
  assert.equal(unitLines(svg), 0, "a plain box shows no cubes");
  assert.match(page, /<div class="beside"><svg class="box-figure"[\s\S]*?<\/svg><div class="work"/);
});

test("on the key the box sits beside the answer, and in the worked example beside the steps", () => {
  const pack = boxed({ box: [5, 2, 3] }, { box: [3, 2, 2] });
  assert.match(key("en", pack), /<div class="beside"><svg class="box-figure"[\s\S]*?<\/svg><div class="notes"><div class="cols answer">/);
  assert.match(sheet("en", pack), /<div class="beside"><div class="cols">[\s\S]*?class="ex-steps"[\s\S]*?<svg class="box-figure"/);
});

test("a full box shows the lines between its unit cubes on the three faces you can see", () => {
  // 5 long, 2 wide, 3 tall: front 4 + 2 lines, top 4 + 1, right side 1 + 2.
  assert.equal(unitLines(drawings(sheet("en", boxed({ box: [5, 2, 3], fill: "full" })))[0]), 14);
});

test("a box with one layer shows only the bottom layer of cubes", () => {
  // 5 long, 3 wide, one cube tall: front 4, top 4 + 2, right side 2.
  const [svg] = drawings(sheet("en", boxed({ box: [5, 3, 4], fill: "layer" })));
  assert.equal(unitLines(svg), 12);
  assert.deepEqual(labels(svg), ["3", "4", "5"]);
});

test("a box whose height the problem asks for is drawn open, with a question mark in place of the height", () => {
  // A closed box drawn to scale would let a student measure the answer off the page.
  const [open] = drawings(sheet("en", boxed({ box: [4, 3, "?"], fill: "layer" })));
  assert.deepEqual(labels(open), ["3", "4", "?"]);
  assert.ok(!open.includes('class="lid"'), "no top on a box of unknown height");
  assert.ok(drawings(sheet("en", boxed({ box: [4, 3, 2] })))[0].includes('class="lid"'));
});

test("the worked example and the key show the drawings too, once each even in two languages", () => {
  const pack = boxed({ box: [5, 2, 3] }, { box: [3, 2, 2], fill: "full" });
  assert.equal(drawings(sheet("both", pack)).length, 2);
  assert.equal(drawings(key("both", pack)).length, 1);
});

test("a drawing is named for a screen reader by its measurements", () => {
  assert.ok(drawings(sheet("en", boxed({ box: [5, 2, 3] })))[0].includes('aria-label="5 × 2 × 3"'));
});

test("a drawing's labels cannot inject HTML", () => assert.ok(!sheet("en", boxed({ box: [5, 2, "<img>"] })).includes("<img>")));

/* ---------- the other pictures: a shape, a number line, a strip, a shaded fraction, a table ---------- */

const SHAPE = { shape: [[0, 0], [6, 0], [6, 4], [0, 4]], sides: ["6 cm", "4 cm", "", ""] };
const LINE = { line: [0, 2], step: "1/4", labels: [0, 1, 2] };

test("a narrow picture of any kind sits beside the space to work in", () => {
  assert.match(sheet("en", boxed(SHAPE)), /<div class="beside"><svg class="figure figure-shape"[\s\S]*?<\/svg><div class="work"/);
});

test("a wide picture goes above the space to work in, across the sheet", () => {
  assert.match(sheet("en", boxed(LINE)), /<div class="stacked"><svg class="figure figure-line"[\s\S]*?<\/svg><div class="work"/);
  assert.match(sheet("en", boxed({ table: [["cups", "2", ""], ["eggs", "3", "6"]] })), /<div class="stacked"><table class="figure figure-table">[\s\S]*?<\/table><div class="work"/);
});

test("on the key a wide picture sits above the answer, and in the worked example above the steps", () => {
  const pack = boxed(LINE, { strip: [{ parts: [[2, "2/5"], [3, "3/5"]], total: "1" }] });
  assert.match(key("en", pack), /<div class="stacked"><svg class="figure figure-line"[\s\S]*?<\/svg><div class="notes"><div class="cols answer">/);
  assert.match(sheet("en", pack), /<section class="example">[\s\S]*?<div class="stacked"><svg class="figure figure-strip"[\s\S]*?<\/svg><div class="cols">/);
});

test("a narrow picture in the worked example sits beside the steps, like a box", () => {
  assert.match(sheet("en", boxed(SHAPE, { shaded: "3/5" })), /<div class="beside"><div class="cols">[\s\S]*?class="ex-steps"[\s\S]*?<svg class="figure figure-shaded"/);
});

test("a fraction in a table is typeset like a fraction in the text", () => {
  const page = sheet("en", boxed({ table: [["x", "3/4"], ["y", ""]] }));
  assert.ok(page.includes("<td><span class=\"tex\" " + tex("\\frac{3}{4}") + ">3/4</span></td>"), page.match(/<table[\s\S]*?<\/table>/)[0]);
});

test("the sheet's styles cover the pictures, and stay scoped to the sheet", () => {
  const css = P.sheetCss(P.themeOf(PACK));
  for (const rule of [".kit-sheet .figure text", ".kit-sheet table.figure th", ".kit-sheet .stacked", ".kit-sheet .beside > .figure"]) {
    assert.ok(css.includes(rule), rule);
  }
  assert.ok(css.split("\n").filter((line) => /^\s*(table)?\.figure/.test(line)).length === 0, "no picture style outside the sheet");
});

test("a picture's words follow the language of the sheet", () => {
  const pack = boxed({ table: [[{ en: "cups", es: "tazas" }, "2"], [{ en: "eggs", es: "huevos" }, "3"]] });
  assert.ok(sheet("es", pack).includes("<th>tazas</th>") && !sheet("es", pack).includes("<th>cups</th>"));
  assert.ok(key("en", pack).includes("<th>cups</th>"));
  assert.ok(sheet("both", pack).includes("<th>cups / tazas</th>"));
});

/* ---------- open problems, a sheet with no worked example, and a solution shown on a problem ---------- */

const OPEN = { id: "p3", level: "stretch", form: "always", open: true,
  text: { en: "Is the sum of two fractions always more than each of them? Explain.", es: "¿La suma siempre es mayor? Explica." },
  look_for: { en: ["Tries more than one pair.", "Says why: adding 1/2 or any amount above zero makes more."], es: ["Prueba más de un par.", "Dice por qué."] },
  work: { en: "Use words and a drawing.", es: "Usa palabras y un dibujo." },
  hints: { en: ["A.", "B.", "C."], es: ["A.", "B.", "C."] } };
const withOpen = { ...PACK, problem: [...PACK.problem, OPEN] };
const item = (page, n) => page.split('<li class="problem">')[n].split("</li>\n")[0];

test("an open problem has no answer line on the worksheet, and room to write", () => {
  const page = sheet("en", withOpen);
  assert.ok(item(page, 1).includes('class="answer-line"'), "a checked problem keeps its answer line");
  assert.ok(!item(page, 3).includes('class="answer-line"'));
  assert.ok(item(page, 3).includes('class="work" style="--space: 3in"'), "more room than a checked problem: it holds a drawing and sentences");
  assert.ok(item(page, 1).includes('class="work" style="--space: 1.5in"'));
  assert.ok(page.includes("/ 3</div>"), "it still counts in the score");
});

test("the key says what to look for in an open problem, and that no program checked it", () => {
  const page = key("en", withOpen), open = item(page, 3);
  assert.match(open, /<p class="label">What to look for<\/p><div class="cols"><ul lang="en" class="look-for"><li>Tries more than one pair\.<\/li><li>Says why: adding /);
  assert.ok(open.includes(tex("\\frac{1}{2}")), "math in it is typeset");
  assert.ok(open.includes("No program can check this one"));
  assert.ok(!open.includes("Answer:"));
  assert.ok(item(page, 1).includes("Answer:") && !item(page, 1).includes("What to look for"));
});

test("answers at a glance lists the answers a program worked out, under their own numbers", () => {
  const glance = key("en", { ...PACK, problem: [PACK.problem[0], OPEN, PACK.problem[1]] }).match(/<section class="glance">[\s\S]*?<\/section>/)[0];
  assert.deepEqual([...glance.matchAll(/<span class="num">(\d+)<\/span>/g)].map((m) => m[1]), ["1", "3"]);
});

test("both languages of an open problem are shown side by side", () => {
  const open = item(key("both", withOpen), 3);
  assert.ok(open.includes("What to look for / Qué buscar") && open.includes("<li>Prueba más de un par.</li>"));
});

test("a pack that says it has no worked example prints none", () => {
  const page = sheet("en", { ...PACK, example: false });
  assert.ok(!page.includes('class="example"') && page.includes('<li class="problem">'));
  assert.ok(key("en", { ...PACK, example: false }).includes("Answer:"));
  assert.throws(() => sheet("en", { ...PACK, example: undefined }), /worked example/);
});

test("a problem can show a solution on the sheet, with blanks to fill in", () => {
  const steps = { en: ["3 fifths and 4 fifths are ___ fifths.", "That is 1 whole and ___ fifths: \\(1\\frac{x_1}{5}\\)."], es: ["3 quintos y 4 quintos son ___ quintos.", "Es 1 entero y ___ quintos."] };
  const pack = { ...PACK, problem: [{ ...PACK.problem[0], steps }, PACK.problem[1]] };
  const first = item(sheet("en", pack), 1);
  assert.match(first, /<div class="cols"><ol lang="en" class="ex-steps shown"><li>3 fifths and 4 fifths are <span class="fill"><\/span> fifths\.<\/li><li>/);
  assert.equal((first.match(/class="fill"/g) || []).length, 2);
  assert.ok(first.includes(tex("1\\frac{x_1}{5}")), "an underscore inside math stays math");
  assert.ok(first.indexOf('class="ex-steps shown"') < first.indexOf('class="work"'), "above the space to work in");
  assert.ok(item(key("en", pack), 1).includes('class="ex-steps shown"'), "and on the key");
  assert.ok(!item(sheet("en", pack), 2).includes("ex-steps"));
});

test("the words for an open problem are needed only by a pack that has one", () => {
  const ht = { ...HAITIAN };
  assert.ok(sheet("ht", ht).includes("Fèy egzèsis"));
  const open = { ...OPEN, text: { ht: "Eksplike." }, look_for: { ht: ["Yon bagay."] }, work: { ht: "Ekri." }, hints: { ht: ["A.", "B.", "C."] } };
  assert.throws(() => key("ht", { ...ht, problem: [...ht.problem, open] }), /lookFor/);
  const words = { ht: { ...ht.words.ht, lookFor: "Sa pou w chèche", notChecked: "Pa gen pwogram ki verifye sa." } };
  assert.ok(key("ht", { ...ht, words, problem: [...ht.problem, open] }).includes("Sa pou w chèche"));
});

/* ---------- the picture on the key: how the finished work looks ---------- */

const finished = (figure, key_figure) => ({ ...PACK, problem: [{ ...PACK.problem[0], figure, key_figure }, PACK.problem[1]] });

test("the key draws the finished picture where a problem gives one, and the worksheet keeps its own", () => {
  const pack = finished({ shaded: ["0/5", "0/5"] }, { shaded: ["3/5", "4/5"] });
  const on = (page) => (item(page, 1).match(/class="part on"/g) || []).length;
  assert.equal(on(sheet("en", pack)), 0, "the worksheet's bars are empty, for the student to shade");
  assert.equal(on(key("en", pack)), 7, "the key's are shaded as the work should look");
});

test("a problem whose picture the student draws from nothing shows one on the key only", () => {
  const pack = finished(undefined, { line: [0, 2], step: "1/5", labels: [0, 1, 2], points: [["7/5", "{}"]] });
  assert.ok(!item(sheet("en", pack), 1).includes("<svg"));
  assert.match(item(key("en", pack), 1), /<div class="stacked"><svg class="figure figure-line"[\s\S]*?<\/svg><div class="notes">/);
});

test("the answer on the key's picture is the checked one, in the form the key prints it", () => {
  // The problem's answer is 7/5, shown as a mixed number: 1 2/5.
  const page = item(key("en", finished(undefined, { table: [["miles", "3/5", "4/5"], ["in all", "", "{}"]] })), 1);
  assert.ok(page.includes('<td class="checked"><span class="tex" ' + tex("1\\frac{2}{5}") + ">1 2/5</span></td>"), page.match(/<table[\s\S]*?<\/table>/)[0]);
});

test("the key shows a solution finished where the problem gives it so, and the worksheet keeps its blanks", () => {
  const steps = { en: ["3 fifths and 4 fifths are ___ fifths.", "7 fifths is 1 whole and ___ fifths."] };
  const key_steps = { en: ["3 fifths and 4 fifths are 7 fifths.", "7 fifths is 1 whole and 2 fifths."] };
  const pack = { ...PACK, langs: ["en"], problem: [{ ...PACK.problem[0], steps, key_steps }, PACK.problem[1]] };
  const onSheet = item(sheet("en", pack), 1), onKey = item(key("en", pack), 1);
  assert.equal((onSheet.match(/<span class="fill"><\/span>/g) || []).length, 2);
  assert.ok(!onSheet.includes("are 7 fifths"), "the worksheet does not give the blanks away");
  assert.match(onKey, /<ol lang="en" class="ex-steps shown"><li>3 fifths and 4 fifths are 7 fifths\.<\/li><li>7 fifths is 1 whole and 2 fifths\.<\/li><\/ol>/);
  assert.ok(!onKey.includes('class="fill"'));
});

/* ---------- one way to solve it: a solution in steps on the key, ending in the checked answer ---------- */

const solvedWith = (en, change = {}) => ({ ...PACK, langs: ["en"], problem: [{ ...PACK.problem[0], ...change, solution: { en } }, PACK.problem[1]] });

test("the key prints each problem's solution as numbered steps under its hints, and the worksheet never does", () => {
  const first = item(key("both"), 1);
  assert.match(first, /<p class="label">One way to solve it \/ Una manera de resolverlo<\/p><div class="cols"><ol lang="en" class="solution"><li>3 fifths and 4 fifths are 7 fifths\.<\/li><li>/);
  assert.ok(first.indexOf('class="hints"') < first.indexOf('class="solution"'));
  assert.equal((first.match(/<ol lang="e[ns]" class="solution">/g) || []).length, 2);
  assert.ok(!sheet("both").includes("7 fifths") && !sheet("both").includes("solution"));
});

test("{} in a solution is the checked answer as the key prints it, marked", () => {
  // p1's answer is 7/5, shown as a mixed number.
  const step = item(key("en"), 1).match(/<ol lang="en" class="solution">.*?<\/ol>/)[0];
  assert.ok(step.includes('fifths: <span class="tex checked" ' + tex("1\\frac{2}{5}") + ">1 2/5</span> miles.</li></ol>"), step);
  assert.ok(!key("both").includes("{}"));
  const whole = item(key("en", solvedWith(["Seven hundreds, seven tens and seven ones: {}."], { answer: "777", show_as: undefined })), 1);
  assert.ok(whole.includes('ones: <span class="checked">777</span>.</li>'), whole);
});

test("math that ends = {} has the answer as its own piece, written as math, so that it can be marked", () => {
  const step = item(key("en", solvedWith(["Add the fifths: \\(\\frac{3}{5} + \\frac{4}{5} = {}\\) miles."])), 1).match(/<ol lang="en" class="solution">.*?<\/ol>/)[0];
  assert.ok(step.includes("Add the fifths: <span class=\"tex\" " + tex("\\frac{3}{5} + \\frac{4}{5} = {}") + ">3/5 + 4/5 =</span>" +
    '<span class="tex checked" ' + tex("1\\frac{2}{5}") + ">1 2/5</span> miles.</li>"), step);
});

test("{} anywhere else in math is the answer written in place", () => {
  const step = item(key("en", solvedWith(["Twice as far is \\(2 \\times {} = \\frac{14}{5}\\), and \\(\\boxed{}\\) is the answer."])), 1).match(/<ol lang="en" class="solution">.*?<\/ol>/)[0];
  assert.ok(step.includes("<span class=\"tex\" " + tex("2 \\times {1\\frac{2}{5}} = \\frac{14}{5}") + ">"), step);
  assert.ok(step.includes("<span class=\"tex\" " + tex("\\boxed{1\\frac{2}{5}}") + ">"), step);
});

test("a pack whose checked problem has no solution in steps is not made into a page", () => {
  const none = { ...PACK, problem: [{ ...PACK.problem[0], solution: undefined }, PACK.problem[1]] };
  assert.throws(() => key("en", none), /Problem p1 needs a solution in en/);
  assert.throws(() => sheet("es", none), /Problem p1 needs a solution in es/);
  const prose = { ...PACK, problem: [{ ...PACK.problem[0], solution: { en: "7 fifths is {}.", es: "7 quintos son {}." } }, PACK.problem[1]] };
  assert.throws(() => key("en", prose), /Problem p1 needs a solution in en/);
});

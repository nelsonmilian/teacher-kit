// A confirmed pack becomes a worksheet and an answer key, drawn in the pack's theme.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { wasm, reportToKitResults } from "./helpers.mjs";
const require = createRequire(import.meta.url);
require("../themes.js");
const Grader = require("../grader.js");
const P = require("../pages.js");

const EXAMPLE = {
  answer: "1", unit: { en: "mile", es: "milla" }, check: "return F(2, 5).add(F(3, 5));",
  text: { en: "Ana walked 2/5 of a mile, then 3/5 of a mile. How far in all?", es: "Ana caminó 2/5 de milla y luego 3/5. ¿Cuánto en total?" },
  steps: { en: ["Both are fifths, so count the fifths: 2 + 3 = 5 fifths.", "5 fifths make one whole."],
           es: ["Los dos son quintos: 2 + 3 = 5 quintos.", "5 quintos forman un entero."] }
};
// What pack_file.py resolves a pack's citations to, framework by framework: here one framework, with no heading of its
// own, so the pack's own word heads its standards and its practices.
function cites(standards, practices = [], links = {}, chapters = undefined) {
  const codes = (list) => ({ codes: list.map((code) => ({ code, link: links[code] })) });
  return { groups: [{ framework: "us-fl.best-math-2025", ...(standards.length ? { standards: codes(standards) } : {}),
                      ...(practices.length ? { practices: codes(practices) } : {}) }], ...(chapters ? { chapters } : {}) };
}
const PACK = {
  grade: 4, citations: cites(["MA.4.FR.2.2"]), example: EXAMPLE, langs: ["en", "es"],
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
test("the sheet styles print their colours on the printer's own paper, or on the paper the pack names", () => {
  const css = P.sheetCss(P.themeOf(PACK));
  assert.ok(css.includes("print-color-adjust: exact") && css.includes("@page { margin: .45in .5in; }") && !/@page \{[^}]*size:/.test(css));
  assert.ok(P.sheetCss(P.themeOf(PACK), "a4").includes("@page { size: A4; margin: .45in .5in; }"));
  assert.ok(P.sheetCss(P.themeOf(PACK), "letter").includes("@page { size: letter; margin: .45in .5in; }"));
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
  assert.equal(P.gradeName("en", "HS"), "High school content");
  assert.equal(P.gradeName("en", "hs"), "High school content");
  assert.equal(P.gradeName("en", 10), "Grade 10 content");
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

test("a box whose height the problem asks for is drawn dashed to its top, with a question mark bracketed over its height", () => {
  // A box drawn solid and to scale would let a student measure the answer off the page.
  const [open] = drawings(sheet("en", boxed({ box: [4, 3, "?"], fill: "layer" })));
  assert.deepEqual(labels(open), ["3", "4", "?"]);
  assert.ok(!open.includes('class="lid"') && open.includes('class="lid rise"') && open.includes('class="reach"'), "a dashed top, and a bracket beside it");
  const known = drawings(sheet("en", boxed({ box: [4, 3, 2] })))[0];
  assert.ok(known.includes('class="lid"') && !known.includes('class="reach"'));
});

test("a classic sheet's later pages say its title, a name and the page, in the sheet's language, and its room to work in can give", () => {
  const html = sheet("en", PACK), css = /<style>([\s\S]*?)<\/style>/.exec(html)[1];
  assert.ok(css.includes("@page kit-worksheet {") && css.includes("@page kit-worksheet:first {") && css.includes('counter(page) " / " counter(pages)') && css.includes("Name ____"));
  assert.match(html, /<ol class="problems" data-page="7\.27 10\.1">/);
  assert.ok(html.includes('class="work"') && !html.includes("data-fixed"));
  const answers = key("en", PACK);
  assert.ok(answers.includes("@page kit-key {") && !answers.includes("Name ____"));
  // A sheet with a line of its own on each page has no second one, and a title cannot close the styles.
  assert.ok(!sheet("en", { ...PACK, layout: { one_per_page: true } }).includes("@page kit-"));
  const odd = sheet("en", { ...PACK, title: { en: 'a "b" </style><b>c' } });
  assert.ok(!/content: "[^"]*</.test(odd) && odd.includes("\\22 b\\22 "));
  // Room whose height the pack sets is never made shorter.
  const set = { ...PACK, problem: PACK.problem.map((problem) => ({ ...problem, work_rows: 8 })) };
  assert.ok(sheet("en", set).includes("data-fixed"));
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

test("a picture of the early years sits on the sheet like any other, and on the key", () => {
  const pack = boxed({ ten_frame: 7 }, { objects: [20, 15] });
  assert.match(sheet("en", pack), /<div class="beside"><svg class="figure figure-ten_frame"[\s\S]*?<\/svg><div class="work"/);
  assert.match(sheet("en", pack), /<section class="example">[\s\S]*?<div class="stacked"><svg class="figure figure-objects"/);
  const finished = { ...PACK, problem: [{ ...PACK.problem[0], figure: { ten_frame: 0 }, key_figure: { ten_frame: 7 } }, PACK.problem[1]] };
  assert.match(key("en", finished), /<svg class="figure figure-ten_frame"[^>]*aria-label="7"/);
  assert.match(sheet("en", finished), /<svg class="figure figure-ten_frame"[^>]*aria-label="0"/);
});

test("the sheet's styles cover the pictures, and stay scoped to the sheet", () => {
  const css = P.sheetCss(P.themeOf(PACK));
  for (const rule of [".kit-sheet .figure text", ".kit-sheet table.figure th", ".kit-sheet .stacked", ".kit-sheet .beside > .figure",
    ".kit-sheet .figure .thing, .kit-sheet .figure .counter", ".kit-sheet .figure .hand.hour", ".kit-sheet .figure .coin.copper",
    ".kit-sheet .figure .c-red {", ".kit-sheet .figure .c-white {", ".kit-sheet .figure .thing .m"]) {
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
  assert.ok(glance.includes("See the page: 2"), glance);
  const esGlance = key("es", { ...PACK, problem: [PACK.problem[0], OPEN, PACK.problem[1]] }).match(/<section class="glance">[\s\S]*?<\/section>/)[0];
  assert.ok(esGlance.includes("Ver en la página: 2"), esGlance);
  const multiSkip = key("en", { ...PACK, problem: [OPEN, OPEN, PACK.problem[0], OPEN, PACK.problem[1]] }).match(/<section class="glance">[\s\S]*?<\/section>/)[0];
  assert.ok(multiSkip.includes("See the page: 1, 2, 4"), multiSkip);
  const allChecked = key("en", PACK).match(/<section class="glance">[\s\S]*?<\/section>/)[0];
  assert.ok(!allChecked.includes("glance-skip"), allChecked);
  const htSkip = key("ht", {
    ...HAITIAN,
    words: { ht: { ...HAITIAN.words.ht, lookFor: "Sa pou w chèche", notChecked: "Pa tcheke." } },
    problem: [HAITIAN.problem[0], { ...OPEN, text: { ht: "Eksplike." }, look_for: { ht: ["Yon bagay."] }, work: { ht: "Ekri." }, hints: { ht: ["A.", "B.", "C."] } }],
  }).match(/<section class="glance">[\s\S]*?<\/section>/)[0];
  assert.ok(!htSkip.includes("glance-skip"), htSkip);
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

/* ---------- a sheet for young children, who do not read yet ---------- */

const YOUNG = {
  grade: "K", sheet: "young", langs: ["en", "es"], title: { en: "Count to five", es: "Cuenta hasta cinco" },
  for_adult: { en: "Counting up to 5 things. Read each direction aloud.", es: "Contar hasta 5 cosas. Lea cada instrucción en voz alta." },
  problem: [
    { id: "frogs", answer: "4", check: "return figure.objects;", figure: { objects: 4, as: "frog" }, choices: [3, 4, 5],
      text: { en: "Count the frogs. Circle the number.", es: "Cuenta las ranas. Encierra el número." },
      hints: { en: ["Touch each frog as you count."], es: ["Toca cada rana al contar."] } },
    { id: "ducks", answer: "3", check: "return figure.objects;", figure: { objects: 3, as: "duck" }, unit: { en: "ducks", es: "patos" },
      text: { en: "Count the ducks. Write the number.", es: "Cuenta los patos. Escribe el número." } },
    { id: "blue", answer: "1, 3", check: "return figure.pick.map(function (t, i) { return /blue/.test(t) ? i + 1 : 0; }).filter(Boolean).join(', ');",
      figure: { pick: ["blue fish", "red apple", "blue car"] },
      text: { en: "Circle the blue things.", es: "Encierra las cosas azules." } },
    { id: "draw", open: true, text: { en: "Draw 2 apples.", es: "Dibuja 2 manzanas." },
      look_for: { en: ["Two things, however they are drawn."], es: ["Dos cosas, como sea que estén dibujadas."] } }
  ]
};
const problems = (page) => page.split('<li class="problem">').slice(1);
const attrs = (tag) => Object.fromEntries([...tag.matchAll(/([\w-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));

test("a young sheet has no worked example, grid, answer line, level tag, score or line about showing work", () => {
  const page = sheet("en", YOUNG);
  assert.match(page, /<article class="kit-sheet young /);
  for (const gone of ['class="work"', 'class="answer-line"', 'class="level"', 'class="score"', 'class="example"', "Show your work", 'class="directions"']) {
    assert.ok(!page.includes(gone), gone);
  }
  assert.ok(page.includes("Name") && !page.includes("Date"), "a line for the child's name, and no more");
  assert.ok(page.includes("Kindergarten content") && page.includes("Count to five"));
});

test("each activity on a young sheet is one direction to read aloud and a large picture", () => {
  const [frogs] = problems(sheet("en", YOUNG));
  assert.match(frogs, /<p lang="en" class="say">Count the frogs\. Circle the number\.<\/p>/);
  const width = (svg) => Number(/width="([\d.]+)in"/.exec(svg)[1]);
  const drawn = /<svg class="figure figure-objects"[^>]*>/.exec(frogs)[0];
  const usual = /<svg class="figure figure-objects"[^>]*>/.exec(sheet("en", boxed({ objects: 4, as: "frog" })))[0];
  assert.ok(width(drawn) > 1.6 * width(usual), "drawn much larger than on the sheet for older children");
});

test("a young sheet prints the numbers to choose from, to circle one, and none is circled", () => {
  const [frogs] = problems(sheet("en", YOUNG));
  const choices = /<div class="choices">(<svg class="figure figure-pick"[\s\S]*?<\/svg>)<\/div>/.exec(frogs);
  assert.ok(choices, frogs);
  assert.deepEqual([...choices[1].matchAll(/<text class="numeral"[^>]*>(\d+)</g)].map((m) => m[1]), ["3", "4", "5"]);
  assert.ok(!choices[1].includes('class="ring"') && !frogs.includes('class="write"'));
});

test("without choices a young sheet prints a box to write the answer in, with its unit", () => {
  const [, ducks, blue] = problems(sheet("en", YOUNG));
  assert.match(ducks, /<div class="write"><span class="box"><\/span><span class="unit">ducks<\/span><\/div>/);
  assert.ok(!blue.includes('class="write"') && !blue.includes('class="choices"'), "a picture the child answers on needs neither");
});

test("a ruler at its true size stays that size on a young sheet, and a picture the child writes on needs no box", () => {
  const pack = { ...YOUNG, problem: [
    { id: "crayon", answer: "3", check: "return F(figure.measure[1]);", figure: { ruler: 6, life_size: "in", measure: [0, 3], as: "crayon" },
      text: { en: "How long is the crayon?", es: "¿Cuánto mide el crayón?" } },
    { id: "back", answer: "17, 16", check: "return Ordered(figure.missing);", figure: { path: 10, from: 20, step: -1, missing: [17, 16] },
      text: { en: "Write the missing numbers.", es: "Escribe los números que faltan." } }] };
  const [crayon, back] = problems(sheet("en", pack));
  const width = Number(/<svg class="figure figure-ruler life"[^>]*width="([\d.]+)in"/.exec(crayon)[1]);
  assert.ok(width > 6.3 && width < 6.8, String(width));
  assert.ok(crayon.includes('class="write"') && !back.includes('class="write"'), "the numbers left out of the path are written on it");
});

test("an open activity on a young sheet gets room to draw, and a picture only if it has one", () => {
  const [, , , draw] = problems(sheet("en", YOUNG));
  assert.ok(draw.includes('<div class="draw"></div>') && !draw.includes("<svg") && !draw.includes('class="write"'));
});

test("the line for the adult is at the foot of a young sheet, in the sheet's language", () => {
  assert.match(sheet("en", YOUNG), /<p lang="en"><b>For the adult:<\/b> Counting up to 5 things\. Read each direction aloud\.<\/p>/);
  assert.match(sheet("es", YOUNG), /<b>Para el adulto:<\/b> Contar hasta 5 cosas/);
  assert.ok(!sheet("en", { ...YOUNG, for_adult: undefined }).includes("For the adult"));
  assert.ok(sheet("both", YOUNG).includes("Count the frogs") && sheet("both", YOUNG).includes("Cuenta las ranas"));
});

test("the key to a young sheet shows each activity finished: the number circled, the things circled", () => {
  const [frogs, ducks, blue, draw] = problems(key("en", YOUNG));
  assert.equal((/<div class="choices">[\s\S]*?<\/div>/.exec(frogs)[0].match(/class="ring"/g) || []).length, 1);
  const ring = attrs(/<ellipse class="ring"[^>]*>/.exec(frogs)[0]), four = attrs(/<text class="numeral"[^>]*>4</.exec(frogs)[0]);
  assert.ok(Math.abs(Number(ring.cx) - Number(four.x)) < 0.02, "the ring is round the 4");
  assert.ok(frogs.includes("Answer: 4") && frogs.includes("Touch each frog as you count."));
  assert.ok(ducks.includes("Answer: 3 ducks") && !ducks.includes("Hint"), "no hints are printed when the pack gives none");
  assert.equal((blue.match(/class="ring"/g) || []).length, 2);
  assert.ok(draw.includes("What to look for") && draw.includes("Two things, however they are drawn."));
  for (const gone of ["One way to solve it", 'class="level"', "Show your work"]) { assert.ok(!key("en", YOUNG).includes(gone), gone); }
  assert.ok(key("en", YOUNG).includes("Counting up to 5 things."), "the key repeats the line for the adult");
});

test("where the answer is a place in the picture, the key shows it on the picture and prints no number for it", () => {
  const [, , blue] = problems(key("en", YOUNG));
  assert.ok(!blue.includes("Answer:"), "1, 3 would read as a count; the two rings say it");
  const glance = /<section class="glance">[\s\S]*?<\/section>/.exec(key("en", YOUNG))[0];
  assert.deepEqual([...glance.matchAll(/<span class="num">(\d)<\/span>([^<]*)</g)].map((m) => m[1] + ":" + m[2]), ["1:4", "2:3 ducks"]);
  const next = { ...YOUNG.problem[2], id: "next", answer: "blue square", check: "var p = figure.pattern; return p[p.indexOf('?') - 2];",
    figure: { pattern: ["red circle", "blue square", "red circle", "?"] } };
  assert.ok(key("en", { ...YOUNG, problem: [next] }).includes("Answer: blue square"), "what goes in a pattern's box has a name, so it is printed");
});

test("on the sheet for older children, a picture to answer on takes the place of the answer line", () => {
  const picked = { ...PACK, problem: [{ ...PACK.problem[1], answer: "1, 3", figure: { pick: ["hexagon", "square", "hexagon"] } }, PACK.problem[0]] };
  const [first, second] = problems(sheet("en", picked));
  assert.ok(!first.includes('class="answer-line"') && second.includes('class="answer-line"'));
  assert.equal((problems(key("en", picked))[0].match(/class="ring"/g) || []).length, 2);
});

test("a young sheet's activity needs its text in every language, and takes at most three hints", () => {
  const less = (change) => ({ ...YOUNG, problem: [{ ...YOUNG.problem[0], ...change }] });
  assert.throws(() => sheet("es", less({ text: { en: "Count." } })), /frogs has no text in es/);
  assert.throws(() => key("en", less({ hints: { en: ["a", "b", "c", "d"], es: ["a"] } })), /at most three hints/);
  assert.throws(() => sheet("en", less({ figure: undefined })), /frogs needs a picture/);
  assert.throws(() => sheet("en", less({ choices: [3, 5] })), /none of its choices is its answer/);
});

test("the styles for a young sheet are scoped to it, so the sheet for older children is unchanged", () => {
  const css = P.sheetCss(P.themeOf(YOUNG));
  for (const rule of [".kit-sheet.young .say", ".kit-sheet.young .write .box", ".kit-sheet.young .draw", ".kit-sheet.young .for-adult"]) {
    assert.ok(css.includes(rule), rule);
  }
});

/* ---------- a book for young children: a cover, one activity to a page, the answers at the back ---------- */

const BOOK = {
  grade: "K", sheet: "book", langs: ["en", "es"],
  citations: cites(["MA.K.NSO.1.1", "MA.K.GR.1.1"], [], {}, { count: [{ code: "MA.K.NSO.1.1" }], shapes: [{ code: "MA.K.GR.1.1" }] }),
  title: { en: "Lila counts", es: "Lila cuenta" },
  for_adult: { en: "Read each page aloud.", es: "Lea cada página en voz alta." },
  cover: { figure: { scene: [{ thing: "house", at: [3, 2], size: 3 }], room: [6, 4] }, subtitle: { en: "Count and draw", es: "Contar y dibujar" } },
  chapter: [{ id: "count", title: { en: "Counting", es: "Contamos" } }, { id: "shapes", title: { en: "Shapes", es: "Figuras" } }],
  problem: [
    { ...YOUNG.problem[0], chapter: "count", story: { en: "Lila meets frogs by the pond.", es: "Lila ve ranas junto al estanque." },
      for_adult: { en: "Counting to 4.", es: "Contar hasta 4." } },
    { ...YOUNG.problem[1], chapter: "count" },
    { id: "tri", chapter: "shapes", answer: "1, 3", check: "return '1, 3';", figure: { pick: ["triangle", "circle", "triangle"], mark: "color" },
      text: { en: "Color the triangles.", es: "Colorea los triángulos." } },
    { ...YOUNG.problem[3], chapter: "shapes" }]
};
const bookPages = (html) => html.split(/<section class="page /).slice(1).map((one) => ({ kind: /^\w+/.exec(one)[0], html: one }));

test("a book is a cover, a page for the adult, one activity to a page, and the answers at the back", () => {
  const html = sheet("en", BOOK);
  assert.match(html, /<article class="kit-sheet young book /);
  assert.deepEqual(bookPages(html).map((one) => one.kind), ["cover", "inside", "activity", "activity", "activity", "activity", "answers"]);
  const [cover, inside] = bookPages(html);
  assert.ok(cover.html.includes('<h1 lang="en">Lila counts</h1>') && cover.html.includes("Count and draw"));
  assert.ok(cover.html.includes("This book belongs to") && cover.html.includes("figure-scene"), "a line for the child's name, under the cover's picture");
  assert.ok(inside.html.includes("Read each page aloud."));
  const contents = [...inside.html.matchAll(/<span class="chapter-name">([^<]*)<\/span><span class="leader"><\/span><span class="at">(\d+)</g)].map((m) => m[1] + " " + m[2]);
  assert.deepEqual(contents, ["Counting 1", "Shapes 3"], "each chapter, and the page it starts on");
});

test("each page of a book has its number, its chapter, a line of the story, the direction and a line for the adult", () => {
  const [, , frogs, ducks, tri, draw] = bookPages(sheet("en", BOOK));
  assert.ok(frogs.html.includes('<h2 class="chapter">Counting</h2>') && !ducks.html.includes('<h2 class="chapter">'), "a chapter's title opens its first page");
  assert.match(ducks.html, /<span class="chapter-name">Counting<\/span><span class="page-number">2<\/span>/);
  assert.match(frogs.html, /<p lang="en" class="story">Lila meets frogs by the pond\.<\/p>[\s\S]*class="say">Count the frogs\. Circle the number\./);
  assert.match(frogs.html, /<b>For the adult:<\/b> Counting to 4\.[\s\S]*<p class="codes">MA\.K\.NSO\.1\.1<\/p>/);
  assert.ok(!ducks.html.includes("For the adult"), "a page with no note has none");
  assert.ok(ducks.html.includes('class="write"') && !tri.html.includes('class="write"') && draw.html.includes('<div class="draw"></div>'));
});

test("a book prints its things in outline to color in, and the answers at the back keep a colored answer colored", () => {
  const pages = bookPages(sheet("en", BOOK)), frogs = pages[2].html, tri = pages[4].html, answers = pages[6].html;
  assert.equal((frogs.match(/class="thing plain/g) || []).length, 4, "frogs a young sheet draws green");
  assert.equal((tri.match(/class="thing plain/g) || []).length, 3);
  const finished = answers.split("<li>")[3];
  assert.equal((finished.match(/class="thing plain/g) || []).length, 1, "the triangles colored, the circle left to color");
  assert.ok(!bookPages(sheet("en", { ...BOOK, in_colour: true }))[2].html.includes("thing plain"), "in color where the pack says");
  assert.ok(!sheet("en", YOUNG).includes("thing plain"), "a young sheet is not changed");
});

test("the answers at the back show each page finished, nine to a sheet of paper", () => {
  const many = { ...BOOK, chapter: [BOOK.chapter[0]], problem: Array.from({ length: 10 }, (_, n) => ({ ...YOUNG.problem[0], id: "f" + n, chapter: "count" })) };
  const answers = bookPages(sheet("en", many)).filter((one) => one.kind === "answers");
  assert.equal(answers.length, 2);
  assert.ok(answers[0].html.includes("<h2>Answers</h2>") && !answers[1].html.includes("<h2>"));
  assert.deepEqual(answers.map((one) => (one.html.match(/<li>/g) || []).length), [9, 1]);
  assert.equal((answers[0].html.split("<li>")[1].match(/class="ring"/g) || []).length, 1, "the 4 circled");
});

test("a book is in the language it is printed in, and its styles are its own", () => {
  const html = sheet("es", BOOK);
  for (const word of ["Este libro es de", "En este libro", "Respuestas", "Para el adulto:", "Lila ve ranas"]) { assert.ok(html.includes(word), word); }
  const css = P.sheetCss(P.themeOf(BOOK));
  for (const rule of [".kit-sheet.book .page", ".kit-sheet.book .cover", ".kit-sheet.book .cover-art", ".kit-sheet.book .cover-art > img"]) { assert.ok(css.includes(rule), rule); }
});

test("a book renders a cover image and raster stamps using outline in colouring mode and color for finished answers or in_colour", () => {
  const colorImg = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGMAAQAABQABDQottAAAAABJRU5ErkJggg==";
  const outlineImg = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
  const illustrated = {
    ...BOOK,
    cover: { image: colorImg, outline: outlineImg, alt: { en: "Lila and Pip", es: "Lila y Pip" }, subtitle: BOOK.cover.subtitle },
    things: { gem: { image: colorImg, outline: outlineImg } },
    chapter: [BOOK.chapter[0]],
    problem: [
      { id: "gems", chapter: "count", answer: "2", check: "return figure.any;",
        figure: { objects: 3, as: "gem", mark: "color", any: 2 },
        text: { en: "Color 2 gems.", es: "Colorea 2 gemas." } }
    ]
  };
  const [cover, , activity, answers] = bookPages(sheet("en", illustrated));
  assert.ok(cover.html.includes('<img class="cover-image" src="' + outlineImg + '" alt="Lila and Pip">'), "coloring book cover uses outline");
  assert.equal((activity.html.match(new RegExp(outlineImg.replace(/[+/=]/g, "\\$&"), "g")) || []).length, 3, "worksheet stamps use outline");
  assert.equal((answers.html.match(new RegExp(colorImg.replace(/[+/=]/g, "\\$&"), "g")) || []).length, 2, "answered gems use color image");
  assert.equal((answers.html.match(new RegExp(outlineImg.replace(/[+/=]/g, "\\$&"), "g")) || []).length, 1, "unanswered gem stays outline");
  const [colorCover, , colorActivity] = bookPages(sheet("en", { ...illustrated, in_colour: true }));
  assert.ok(colorCover.html.includes('<img class="cover-image" src="' + colorImg + '"'), "in_colour cover uses color image");
  assert.equal((colorActivity.html.match(new RegExp(outlineImg.replace(/[+/=]/g, "\\$&"), "g")) || []).length, 3, "mark=color worksheet still uses outline");
  const [esCover] = bookPages(sheet("es", illustrated));
  assert.ok(esCover.html.includes('alt="Lila y Pip"'), "cover alt uses the book's language");
  const [unsafeCover] = bookPages(sheet("en", { ...illustrated, cover: { image: "https://evil.example/c.png" } }));
  assert.ok(!unsafeCover.html.includes("evil.example") && unsafeCover.html.includes('class="emblem"'), "unsafe cover URL falls back to emblem");
  // Optional storybook scene art on a book page uses outline in colouring mode, color in in_colour, and stays off the answers grid.
  const withArt = { ...illustrated, problem: [{ ...illustrated.problem[0], art: { image: colorImg, outline: outlineImg, alt: { en: "Castle scene", es: "Escena del castillo" } } }] };
  const [, , artActivity, artAnswers] = bookPages(sheet("en", withArt));
  assert.ok(artActivity.html.includes('class="page-art"') && artActivity.html.includes('src="' + outlineImg + '" alt="Castle scene"'));
  assert.ok(!artAnswers.html.includes("page-art"), "answers grid keeps only the finished math picture");
  const [, , colorArtActivity] = bookPages(sheet("en", { ...withArt, in_colour: true }));
  assert.ok(colorArtActivity.html.includes('class="page-art"') && colorArtActivity.html.includes('src="' + colorImg + '"'));
});

test("content for four-year-olds is called pre-K, and a pack in another language gives the word for it", () => {
  assert.equal(P.gradeName("en", "PK"), "Pre-K content");
  assert.equal(P.gradeName("es", "pk"), "Contenido de prekínder");
  assert.ok(sheet("en", { ...YOUNG, grade: "PK" }).includes("Pre-K content"));
  const mine = { ...YOUNG, grade: "PK", langs: ["ht"], for_adult: undefined, title: { ht: "Konte" },
    problem: [{ ...YOUNG.problem[1], text: { ht: "Konte kanna yo." }, unit: undefined }] };
  assert.throws(() => sheet("ht", { ...mine, words: { ht: HT_WORDS } }), /ht.*preK/);
  assert.ok(sheet("ht", { ...mine, words: { ht: { ...HT_WORDS, preK: "Kontni preskolè" } } }).includes("Kontni preskolè"));
});

/* ---------- a thing a pack draws itself, and coloring as a way to answer ---------- */

const CANDLES = {
  ...YOUNG,
  things: { candle: { main: "yellow", tall: [-3, 11], parts: [["main", "M -3.4 -3 L 3.4 -3 L 3.4 11 L -3.4 11 Z"],
    ["orange", "M 0 -11 C 3.6 -8.4 2.8 -5.6 0 -5.2 C -2.8 -5.6 -3.6 -8.4 0 -11 Z"]] } },
  problem: [{ id: "tallest", answer: "2", check: "var t = figure.tall; return t.indexOf(Math.max.apply(null, t)) + 1;",
    figure: { pick: ["candle", "candle", "candle"], tall: [1, 2, 1.5], mark: "color" },
    text: { en: "Color the tallest candle.", es: "Colorea la vela más alta." } }]
};

test("a sheet draws the things its pack draws itself, plain where the child is to color them", () => {
  const page = sheet("en", CANDLES), drawn = [...page.matchAll(/<g class="(thing[^"]*)">/g)].map((m) => m[1]);
  assert.deepEqual(drawn, ["thing plain c-yellow", "thing plain c-yellow", "thing plain c-yellow"]);
  assert.ok(page.includes('class="m c-orange"'), "with its own parts");
});

test("the key colors the one the checked answer names, and prints no line of places", () => {
  const page = key("en", CANDLES), drawn = [...page.matchAll(/<g class="(thing[^"]*)">/g)].map((m) => m[1]);
  assert.deepEqual(drawn, ["thing plain c-yellow", "thing c-yellow", "thing plain c-yellow"]);
  assert.ok(!page.includes('class="ring"') && !/Answer: 2/.test(page));
});

test("one pack's own things do not carry over to the next sheet", () => {
  sheet("en", CANDLES);
  const next = sheet("en", { ...YOUNG, problem: [{ ...CANDLES.problem[0], figure: { pick: ["candle", "candle"] }, answer: "1", check: "return 1;" }] });
  assert.ok(!next.includes('class="m c-orange"'));
});

test("a key whose every answer is marked on its picture has no strip of answers at a glance", () => {
  assert.ok(!key("en", CANDLES).includes('class="glance"'));
  assert.ok(key("en", YOUNG).includes('class="glance"'), "one with an answer to print still has it");
});

/* ---------- more ways to mark, on any picture with things in it ---------- */

const MARKS = {
  ...YOUNG, langs: ["en"],
  problem: [
    { id: "out", answer: "3", check: "return figure.any;", figure: { objects: 5, as: "apple", mark: "color", any: 3 }, text: { en: "Color 3 apples." } },
    { id: "order", answer: "2, 1, 3", check: "return 1;", figure: { pick: ["tree", "tree", "tree"], tall: [2, 1, 3], mark: "number" },
      text: { en: "Write 1 under the shortest tree, then 2, then 3." } }
  ]
};

test("objects a child marks need no box to write the answer in", () => {
  const [out, order] = problems(sheet("en", MARKS));
  assert.ok(!out.includes('class="write"'), "the apples are the answer");
  assert.equal([...out.matchAll(/<g class="thing plain/g)].length, 5);
  assert.equal([...order.matchAll(/<rect class="write"/g)].length, 3, "the boxes are in the picture, one under each tree");
  assert.ok(!order.includes('<div class="write">'));
});

test("the key prints how many to mark, because any that many are right, and shows numbers to write in their boxes", () => {
  const [out, order] = problems(key("en", MARKS));
  assert.equal([...out.matchAll(/<g class="thing plain/g)].length, 2);
  assert.match(out, /Answer: [\s\S]*3/);
  assert.ok(!/Answer:/.test(order), "numbers written by each thing say nothing in a line");
  assert.deepEqual([...order.matchAll(/<text class="checked"[^>]*>(\d)<\/text>/g)].map((m) => m[1]), ["2", "1", "3"]);
});

// ---------- a standard from anywhere: the pack gives its code, whose it is and its wording ----------
const OTHER = [{ code: "K.CC.B.4", from: "Common Core State Standards for Mathematics", text: "Connect counting to cardinality." },
               { from: "Our school's <b>pre-K</b> goals", text: "Counts a group of up to ten things & says how many." }];

test("a standard from anywhere is named at the foot of each sheet, by its code or by whose it is", () => {
  const pack = { ...ENGLISH, standard: OTHER };
  assert.deepEqual(P.cited(pack), ["MA.4.FR.2.2", "K.CC.B.4", "Our school's <b>pre-K</b> goals"]);
  assert.deepEqual(P.cited(ENGLISH), ["MA.4.FR.2.2"]);
  assert.deepEqual(P.cited({ ...ENGLISH, citations: undefined }), []);
  const foot = sheet("en", pack).match(/<footer class="foot"><span>(.*?)<\/span>/)[1];
  assert.equal(foot, "MA.4.FR.2.2 · K.CC.B.4 · Our school's &lt;b&gt;pre-K&lt;/b&gt; goals");
});
test("the key prints each such standard in full: its code, its wording and whose it is", () => {
  const page = key("en", { ...ENGLISH, standard: OTHER });
  // A framework with no heading of its own is headed with the kit's neutral words; a catalog names its own.
  assert.ok(page.includes("Standards: MA.4.FR.2.2"));
  assert.ok(!page.includes("Florida"));
  assert.match(page, /<div class="standards small"><p><b>Standards<\/b><\/p>/);
  assert.ok(page.includes("<li><b>K.CC.B.4</b> Connect counting to cardinality. <i>Common Core State Standards for Mathematics</i></li>"));
  assert.ok(page.includes("<li>Counts a group of up to ten things &amp; says how many. <i>Our school's &lt;b&gt;pre-K&lt;/b&gt; goals</i></li>"));
  assert.ok(!key("en", ENGLISH).includes('class="standards'), "a pack with none prints no such heading");
  const practised = { ...ENGLISH, citations: cites(["MA.4.FR.2.2"], ["MA.K12.MTR.6.1"]) };
  assert.ok(key("en", practised).includes("Thinking and reasoning practices: MA.K12.MTR.6.1"));
  assert.ok(key("es", { ...only(PACK, "es"), langs: ["es"], citations: cites(["MA.4.FR.2.2"], ["MA.K12.MTR.6.1"]) }).includes("Prácticas de pensamiento y razonamiento: MA.K12.MTR.6.1"));
  assert.deepEqual(P.cited(practised), ["MA.4.FR.2.2", "MA.K12.MTR.6.1"]);
  assert.ok(!key("en", ENGLISH).includes("reasoning practices"), "a pack with none prints no such line");
  const alone = key("en", { ...ENGLISH, citations: undefined, standard: OTHER });
  assert.ok(!alone.includes("Florida B.E.S.T.") && alone.includes("K.CC.B.4"));
});
test("a language the kit does not ship gives the word for standards only when the pack cites one", () => {
  assert.ok(key("ht", HAITIAN));
  const cites = { ...HAITIAN, standard: OTHER };
  assert.throws(() => key("ht", cites), /no standards word: give it in \[words.ht\]/);
  assert.ok(key("ht", { ...cites, words: { ht: { ...HT_WORDS, standards: "Estanda yo" } } }).includes("<b>Estanda yo</b>"));
  assert.ok(key("es", { ...PACK, standard: OTHER }).includes("<b>Estándares</b>"));
});

// ---------- things to do with the hands: an activity card for the adult, and pages of pieces to print ----------
const HANDS = {
  grade: "PK", sheet: "young", langs: ["en"], title: { en: "Count to three" },
  activity: [{ minutes: 10, title: { en: "Hide & count" }, goal: { en: "Say how many are in a small group at a glance." },
    need: { en: ["5 counters", "a cup"] }, how: { en: ["Put 2 counters under the cup.", "Lift the cup for a moment."] },
    ask: { en: ["How many did you see?"] }, watch: { en: "A child who points at each one is still counting." },
    easier: { en: "Stay with 1, 2 and 3." }, harder: { en: "Go up to 5." } }],
  material: [
    { across: 3, copies: 2, pieces: [1, 2, 3, { card: 1 }, "red apple", { label: { en: "three" } }], title: { en: "Number cards" }, note: { en: "Print on card." } },
    { cut: false, across: 1, pieces: [{ path: 10 }], title: { en: "The board" } }]
};
const count = (html, piece) => html.split(piece).length - 1;

test("an activity is printed as a card for the adult who leads it", () => {
  const card = P.activityCards(HANDS, "en");
  assert.match(card, /^<article class="kit-sheet [^"]*" data-kind="activity"/);
  for (const words of ["Activity card", "Pre-K content", "<h2>Hide &amp; count</h2>", "About 10 minutes", "Say how many are in a small group at a glance.",
    "You need", "<li>5 counters</li><li>a cup</li>", "What to do", "<li>Put 2 counters under the cup.</li><li>Lift the cup for a moment.</li></ol>",
    "Ask", "<li>How many did you see?</li>", "Watch and listen for", "still counting", "To make it easier", "Stay with 1, 2 and 3.",
    "To make it harder", "Go up to 5.", '<footer class="foot">']) {
    assert.ok(card.includes(words), words);
  }
  const bare = { ...HANDS, activity: [{ title: HANDS.activity[0].title, goal: HANDS.activity[0].goal, need: HANDS.activity[0].need, how: HANDS.activity[0].how }] };
  const plain = P.activityCards(bare, "en");
  assert.ok(!plain.includes("Ask") && !plain.includes("minutes") && !plain.includes("To make it"), "a part the card does not have is not headed");
  assert.equal(P.activityCards(ENGLISH, "en"), "", "a pack with none has no card");
});
test("a page of pieces prints each piece in its own place, the set as many times as asked", () => {
  const pages = P.materials(HANDS, "en");
  assert.equal(count(pages, 'data-kind="materials"'), 2, "a page for each");
  const [cards, board] = pages.split("</article>");
  assert.ok(cards.includes("<h2>Number cards</h2>") && cards.includes("Print on card.") && cards.includes("To print"));
  assert.match(cards, /<div class="pieces cut" style="--across: 3">/);
  assert.equal(count(cards, '<div class="piece">'), 12, "six pieces, twice");
  assert.equal(count(cards, '<svg class="figure figure-'), 12);
  assert.equal(count(cards, 'class="figure figure-card"'), 2);
  assert.ok(cards.includes("Cut along the dashed lines."));
  assert.match(board, /<div class="pieces whole" style="--across: 1">/);
  assert.ok(board.includes('class="figure figure-path"') && !board.includes("Cut along"));
  assert.equal(P.materials(ENGLISH, "en"), "");
});
test("the page shows a tab for each thing a pack has, and no worksheet for a pack with no problems", () => {
  assert.deepEqual(P.tabsOf(ENGLISH), ["worksheet", "key", "checks"]);
  assert.deepEqual(P.tabsOf(ENGLISH, true), ["lesson", "worksheet", "key", "checks"]);
  assert.deepEqual(P.tabsOf(HANDS), ["activity", "materials"]);
  assert.deepEqual(P.tabsOf({ ...ENGLISH, ...{ activity: HANDS.activity } }, true), ["lesson", "activity", "worksheet", "key", "checks"]);
});
test("cards and pages to print use the pack's own words in a language the kit does not ship", () => {
  const spanish = JSON.parse(JSON.stringify(HANDS).replaceAll('"en":', '"es":').replace('["en"]', '["es"]'));
  const card = P.activityCards(spanish, "es");
  assert.ok(card.includes("Tarjeta de actividad") && card.includes("Unos 10 minutos") && card.includes("Necesita"));
  assert.ok(P.materials(spanish, "es").includes("Recorte por las líneas punteadas."));
  const haitian = JSON.parse(JSON.stringify(HANDS).replaceAll('"en":', '"ht":').replace('["en"]', '["ht"]'));
  haitian.words = { ht: { ...HT_WORDS, preK: "Kontni preskolè" } };
  assert.throws(() => P.activityCards(haitian, "ht"), /no activity word: give it in \[words.ht\]/);
});

test("a theme banner prints on the worksheet and activity card, not on the key or cut-out materials", () => {
  const banner = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGMAAQAABQABDQottAAAAABJRU5ErkJggg==";
  const themed = { ...ENGLISH, theme: { base: "classic", banner } };
  const ws = P.worksheet(themed, "en");
  assert.ok(ws.includes('<div class="banner"><img src="' + banner + '" alt=""></div>'), ws);
  assert.ok(!P.answerKey(themed, "en").includes('class="banner"'), "key omits decorative banner");
  const themedHands = { ...HANDS, theme: { base: "classic", banner } };
  assert.ok(P.activityCards(themedHands, "en").includes('class="banner"'), "activity card includes banner");
  assert.ok(!P.materials(themedHands, "en").includes('class="banner"'), "cut-out materials keep vertical space");
  assert.ok(P.sheetCss(P.themeOf(themed)).includes(".kit-sheet .banner img"));
});

/* ---------- a problem's own values: what it gives, and what its check kept ---------- */

const Core = require("../core.js");
const GIVEN = {
  ...PACK, langs: ["en"],
  example: { answer: "6", given: { each: 2, bags: 3 }, check: 'let total = given.each * given.bags\nkeep("total", total)\ntotal',
    text: { en: "{given.bags} bags hold {given.each} apples each. How many apples?" },
    steps: { en: ["There are {given.bags} equal groups.", "\\({given.bags} \\times {given.each} = {kept.total}\\)."] } },
  problem: [
    { id: "p1", level: "practice", answer: "8/15", show_as: "fraction", given: { opposite: 8, hypotenuse: 17 },
      check: 'let difference = given.hypotenuse * given.hypotenuse - given.opposite * given.opposite\nkeep("difference", difference)\n' +
        'let adjacent = root(difference)\nkeep("adjacent", adjacent)\ngiven.opposite / adjacent',
      text: { en: "An angle has \\(\\sin\\theta = \\frac{given.opposite}{given.hypotenuse}\\), with opposite side {given.opposite}. What is \\(\\tan\\theta\\)?" },
      work: { en: "Draw the triangle with hypotenuse {given.hypotenuse}." },
      hints: { en: ["The hypotenuse is {given.hypotenuse}.", "Find the third side.", "It is {kept.adjacent}."] },
      solution: { en: ["\\({given.hypotenuse}^2 - {given.opposite}^2 = {kept.difference}\\), and \\(\\sqrt{kept.difference} = {kept.adjacent}\\).", "So \\(\\tan\\theta = {}\\)."] } }
  ]
};
// The results the math engine gives a pack, as the page reads them.
const checked = (pack) => { pack = { ...pack, checker: "dsl" }; return reportToKitResults(wasm.checkPackJson(JSON.stringify(pack)), pack); };
const keptBy = (pack) => Object.fromEntries(checked(pack).map((result) => [result.id, result.kept]));

test("the numbers a problem gives are written into its text, on the worksheet and on the key", () => {
  for (const page of [P.worksheet(GIVEN, "en"), P.answerKey(GIVEN, "en")]) {
    assert.ok(page.includes(tex("\\sin\\theta = \\frac{8}{17}")), "in math, as a group where LaTeX reads one");
    assert.ok(page.includes(", with opposite side 8. What is"));
    assert.ok(page.includes("Draw the triangle with hypotenuse 17."));
    assert.ok(!page.includes("{given."));
  }
  assert.ok(P.worksheet(GIVEN, "en").includes("3 bags hold 2 apples each."));
});

test("the key prints what the check kept in the hints and the steps of the solution, so no step states another number", () => {
  const key = P.answerKey(GIVEN, "en", {}, keptBy(GIVEN));
  assert.ok(key.includes(tex("17^2 - 8^2 = 225")), key.slice(key.indexOf("solution"), key.indexOf("solution") + 400));
  assert.ok(key.includes(tex("\\sqrt{225} = 15")));
  assert.ok(key.includes("</b>It is 15.</span>"));
  assert.ok(!key.includes("{kept."));
});

test("the worked example on the worksheet prints what its check kept", () => {
  const sheet = P.worksheet(GIVEN, "en", keptBy(GIVEN));
  assert.ok(sheet.includes(tex("3 \\times 2 = 6")));
  assert.ok(!sheet.includes("{kept.") && !sheet.includes("15."), "a kept value is not printed where the student is asked");
});

test("a kept value that is math is typeset where it stands in a sentence", () => {
  const pack = { ...GIVEN, example: false, problem: [{ ...GIVEN.problem[0], answer: "2\\sqrt{3}", show_as: "math", given: { square: 12 },
    check: 'let side = root(given.square)\nkeep("side", side)\nside', text: { en: "A square has area {given.square}. How long is a side?" },
    work: { en: "Show it." }, hints: { en: ["A.", "B.", "C."] }, solution: { en: ["The side is {kept.side}, so it is {}."] } }] };
  const key = P.answerKey(pack, "en", {}, keptBy(pack));
  assert.ok(key.includes("The side is " + '<span class="tex" ' + tex("2\\sqrt{3}") + ">"));
});

test("an answer stated as math is typeset on the key, and so is what the gap gives", () => {
  const pack = { ...GIVEN, example: false, problem: [{ id: "p1", level: "practice", answer: "\\frac{9\\pi}{2}", show_as: "math",
    check: "PI * 3 * 3 / 2", trap: "PI * 3 * 3", text: { en: "A half circle has radius 3. What is its area?" },
    work: { en: "Show it." }, hints: { en: ["A.", "B.", "C."] }, solution: { en: ["Half of \\(\\pi r^2\\) is \\({}\\)."] } }] };
  const results = checked(pack), result = results[0];
  assert.ok(result.ok, result.notes.join(" "));
  const key = P.answerKey(pack, "en", P.fromChecks(results).traps);
  assert.ok(key.includes("Answer: " + '<span class="tex" ' + tex("\\frac{9\\pi}{2}") + ">9π/2</span>"), key.slice(key.indexOf("Answer:"), key.indexOf("Answer:") + 200));
  assert.ok(key.includes("The gap gives: " + '<span class="tex" ' + tex("9\\pi") + ">9π</span>"));
  assert.ok(!P.worksheet(pack, "en").includes("9\\pi"));
});

test("a picture's labels print the problem's given numbers, and the key's print what its check kept", () => {
  const Core = require("../core.js");
  const problem = { id: "p1", level: "practice", form: "direct", answer: "56", unit: { en: "square cm", es: "cm cuadrados" },
    given: { long: 8, wide: 7 }, check: 'keep("around", 2 * (given.long + given.wide))\ngiven.long * given.wide',
    figure: { shape: [[0, 0], [8, 0], [8, 7], [0, 7]], sides: ["{given.long} cm", "{given.wide} cm", "", ""] },
    key_figure: { shape: [[0, 0], [8, 0], [8, 7], [0, 7]], sides: ["{given.long} cm", "{given.wide} cm", "{kept.around} around", "{}"] },
    text: { en: "Find the area of the rectangle.", es: "Halla el área del rectángulo." },
    hints: { en: ["A.", "B.", "C."], es: ["A.", "B.", "C."] }, work: { en: "Multiply.", es: "Multiplica." },
    solution: { en: ["Multiply the sides.", "That is {}."], es: ["Multiplica los lados.", "Eso es {}."] } };
  const pack = { ...PACK, example: { ...EXAMPLE, check: "2 / 5 + 3 / 5" }, problem: [problem] };
  const kept = Object.fromEntries(checked(pack).map((r) => [r.id, r.kept]));
  const words = (page) => [...page.split('<li class="problem">')[1].matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]);
  assert.deepEqual(words(P.worksheet(pack, "en", kept)), ["8 cm", "7 cm"]);
  assert.deepEqual(words(P.answerKey(pack, "en", {}, kept)), ["8 cm", "7 cm", "30 around", "56"]);
  assert.ok(!/\{(given|kept)\./.test(P.worksheet(pack, "both", kept) + P.answerKey(pack, "both", {}, kept)), "no place is printed as it was typed");
});

test("the key prints an answer in the form the pack states it in, and a text answer as it is written", () => {
  const stated = (answer, more) => {
    const problem = { ...PACK.problem[0], show_as: undefined, trap: undefined, answer, ...more };
    return P.answerKey({ ...PACK, problem: [problem] }, "en").split('<div class="cols answer"><p lang="en">')[1].split("</p>")[0];
  };
  assert.equal(stated("0.75"), "Answer: 0.75 miles");
  assert.equal(stated("$3.50", { unit: undefined }), "Answer: $3.50");
  assert.equal(stated("40%", { unit: undefined }), "Answer: 40%");
  assert.equal(stated("34,206"), "Answer: 34,206 miles");
  assert.ok(stated("1 3/4").includes(tex("1\\frac{3}{4}")));
  assert.ok(stated("7/4").includes(tex("\\frac{7}{4}")), "an improper fraction stays one unless show_as says mixed");
  // A date written with a slash is text: it is not typeset as a fraction, and not reduced to one half.
  const date = stated("6/12", { show_as: "text" });
  assert.equal(date, "Answer: 6/12 miles");
  assert.ok(!date.includes("frac"));
});

test("in a problem whose answer is a date written with a slash, a date in its words is not stacked as a fraction", () => {
  const dated = { id: "p1", level: "practice", form: "direct", answer: "6/12", show_as: "text",
    check: 'var d = new Date(given.year, given.month - 1, 1 + given.days); return (d.getMonth() + 1) + "/" + d.getDate();',
    given: { year: 2026, month: 6, days: 11 },
    text: { en: "In {given.year}, Ana borrows a book on {given.month}/1 for {given.days} days. On what date (month/day) is it due?" },
    hints: { en: ["Count on.", "Start at 6/1.", "Count {given.days} days on."] }, solution: { en: ["Count on from 6/1: {}."] }, work: { en: "Show how you counted." } };
  // Beside it, a problem whose answer is a fraction: there a/b is a fraction, in the words as in the answer.
  const part = { id: "p2", level: "practice", form: "missing", answer: "1/2", check: "return F(given.days, given.all);", given: { days: 6, all: 12 },
    text: { en: "A book is out for {given.days} of {given.all} days, which is 6/12 of them. What fraction is that in lowest terms?" },
    hints: { en: ["A.", "B.", "C."] }, solution: { en: ["It is {}."] }, work: { en: "Show it." } };
  const pack = { ...PACK, example: false, problem: [dated, part] };
  const [sheetDated, sheetPart] = P.worksheet(pack, "en", {}).split('<li class="problem">').slice(1);
  assert.match(sheetDated, /borrows a book on 6\/1 for 11 days/);
  assert.doesNotMatch(sheetDated, /\\frac/);
  assert.match(sheetPart, /data-tex="\\frac\{6\}\{12\}"/);
  const [keyDated, keyPart] = P.answerKey(pack, "en", {}, {}).split('<li class="problem">').slice(1);
  assert.doesNotMatch(keyDated, /\\frac/);
  assert.match(keyDated, /Start at 6\/1\./);
  assert.match(keyDated, /Count on from 6\/1: <span class="checked">6\/12<\/span>\./);
  assert.match(keyPart, /data-tex="\\frac\{6\}\{12\}"/);
  assert.match(keyPart, /data-tex="\\frac\{1\}\{2\}"/);
  // Math the pack writes itself is still typeset in such a problem.
  const mixed = { ...dated, hints: { en: ["Half, \\(\\frac{1}{2}\\), of June is past 6/15.", "B.", "C."] } };
  const keyMixed = P.answerKey({ ...pack, problem: [mixed] }, "en", {}, {});
  assert.match(keyMixed, /data-tex="\\frac\{1\}\{2\}"/);
  assert.match(keyMixed, /of June is past 6\/15\./);
});

test("a picture's label on the worksheet leaves out the problem's answer, and a pack's alt is said in its place", () => {
  const drawn = (page) => /<svg class="figure figure-shaded"[^>]*aria-label="([^"]*)"/.exec(page)[1];
  const shaded = (figure) => ({ ...ENGLISH, problem: [{ ...ENGLISH.problem[0], figure }, ENGLISH.problem[1]] });
  // The first problem's answer is 7/5: the sheet's picture of it is "?" to a screen reader, and the key's is 7/5.
  assert.equal(drawn(sheet("en", shaded({ shaded: "7/5" }))), "?");
  assert.equal(drawn(key("en", shaded({ shaded: "7/5" }))), "7/5");
  assert.equal(drawn(sheet("en", shaded({ shaded: "3/5" }))), "3/5", "a picture that is not the answer says what it is");
  const told = shaded({ shaded: "7/5", alt: { en: "Two bars, each cut in 5 equal parts; 7 parts are shaded." } });
  assert.equal(drawn(sheet("en", told)), "Two bars, each cut in 5 equal parts; 7 parts are shaded.");
  assert.equal(drawn(key("en", told)), "Two bars, each cut in 5 equal parts; 7 parts are shaded.");
  const both = { ...PACK, problem: [{ ...PACK.problem[0], figure: { shaded: "7/5", alt: { en: "Two bars", es: "Dos barras" } } }, PACK.problem[1]] };
  assert.ok(["Two bars / Dos barras", "Two bars"].includes(drawn(sheet("en", both))));
  assert.ok(!/alt/.test(drawn(sheet("en", both))));
});

test("a drill sheet sets its facts in columns, each with a line for the answer, and keeps the scores on a chart", () => {
  const facts = [["7 \\times 9", "63"], ["56 \\div 8", "7"], ["6 \\times 8", "48"]];
  const drill = { grade: 3, citations: cites(["MA.3.NSO.2.4"]), langs: ["en", "es"], sheet: "drill", minutes: 3, title: { en: "Facts", es: "Datos" },
    problem: facts.map(([shown, answer], n) => ({ id: "f" + (n + 1), answer, check: "return 1;", text: { en: "\\(" + shown + " =\\)", es: "\\(" + shown + " =\\)" } })) };
  const page = P.worksheet(drill, "both");
  assert.equal((page.match(/<ol class="drill" style="--across: \d">([\s\S]*?)<\/ol>/)[1].match(/<li>/g) || []).length, 3);
  assert.equal((page.match(/<span class="blank"><\/span>/g) || []).length, 3);
  // A fact written the same in both languages is written once.
  assert.ok(!/ \/ /.test(page.match(/<span class="fact">([\s\S]*?)<\/span><span class="blank">/)[1]));
  assert.ok(page.includes("Time: 3 minutes") && page.includes("Tiempo: 3 minutos"));
  assert.ok(page.includes("My scores") && (page.match(/<td class="box"><\/td>/g) || []).length === 8);
  assert.ok(!page.includes("Show your work") && !page.includes('class="grid'), "no work line and no grid");
  // The key is the answers at a glance.
  const answers = P.answerKey(drill, "en");
  assert.ok(answers.includes('class="glance"') && !answers.includes('class="problems key"'));
  assert.deepEqual([...answers.matchAll(/<li><span class="num">\d+<\/span>([^<]*)<\/li>/g)].map((m) => m[1]), ["63", "7", "48"]);
});

test("a sheet and its key name the version they are, where the pack has versions", () => {
  const second = { ...PACK, version: "B", versions: ["A", "B"] };
  assert.match(sheet("en", second), /Worksheet · Grade 4 content · Version B/);
  assert.match(key("es", second), /Versión B/);
  assert.ok(!/Version/.test(sheet("en", PACK)), "a pack with one version names none");
});

test("an answer typed on screen is read as the kit reads a stated answer: the same value, written any usual way", () => {
  const fits = (problem, typed) => Grader.typedFits(problem, typed);
  assert.deepEqual(["84", " 84 ", "84.0", "85", ""].map((t) => fits({ answer: "84" }, t)), [true, true, true, false, false]);
  assert.deepEqual(["1 2/5", "7/5", "1.4"].map((t) => fits({ answer: "7/5", show_as: "mixed" }, t)), [true, true, true]);
  assert.deepEqual(["(2,3)", "(3, 2)"].map((t) => fits({ answer: "(2, 3)" }, t)), [true, false]);
  assert.deepEqual(["B", "b", "6", "A"].map((t) => fits({ answer: "6", choices: ["4", "6", "8"] }, t)), [true, true, true, false]);
  assert.deepEqual(["11.5", "13.5"].map((t) => fits({ answer: "12", within: 1 }, t)), [true, false]);
  assert.equal(fits({ open: true, answer: "4" }, "4"), null, "no program says whether an open answer is right");
});

test("a page for students has its worksheet alone, and on screen a box for each answer a program can check", () => {
  assert.deepEqual(P.tabsOf({ ...PACK, for: "students" }, true), ["lesson", "worksheet"]);
  assert.deepEqual(P.tabsOf({ title: PACK.title, for: "students", sheets: { en: "" } }, false), ["worksheet"]);
  // The box is drawn by web/onscreen_draw.js, which the build loads only for a page to answer on screen: without it,
  // such a sheet is not drawn, and no other sheet has a box or its styles.
  assert.throws(() => sheet("en", { ...ENGLISH, on_screen: true }), /web\/onscreen_draw\.js/);
  const O = require("../onscreen_draw.js");
  const onScreen = sheet("en", { ...ENGLISH, on_screen: true });
  assert.equal((onScreen.match(/<div class="on-screen" data-item="p\d">/g) || []).length, 2);
  assert.ok(!sheet("en", ENGLISH).includes("on-screen"));
  assert.ok(P.sheetCss(P.themeOf(ENGLISH), undefined, undefined, { ...ENGLISH, on_screen: true }).includes(".kit-sheet .on-screen {"));
  assert.ok(!P.sheetCss(P.themeOf(ENGLISH), undefined, undefined, ENGLISH).includes("on-screen"));
  assert.deepEqual(O.hintsOf(ENGLISH.problem[0], "en").length, 3);
  assert.ok(typeof O.live("en").enterAnswer === "string" && O.live("en").enterAnswer.trim().length > 0);
  assert.ok(typeof O.live("es").enterAnswer === "string" && O.live("es").enterAnswer.trim().length > 0);
  assert.notEqual(O.live("en").enterAnswer, O.live("es").enterAnswer);
  assert.equal(O.live("en").numberFormat, "Number format");
  assert.equal(O.live("es").numberFormat, "Formato de números");
  assert.ok(typeof O.live("en").writtenIn === "string" && O.live("en").writtenIn.includes("{}"));
  assert.ok(typeof O.live("es").writtenIn === "string" && O.live("es").writtenIn.includes("{}"));
  const V = require("../view.js");
  const biDiff = V.page({ ...ENGLISH, langs: ["en", "es"], numbers: { es: { decimal: "," } }, title: { en: "T", es: "T" },
    example: { ...ENGLISH.example, text: { en: "2 + 3?", es: "¿2 + 3?" }, steps: { en: ["A", "{}"], es: ["A", "{}"] } },
    problem: ENGLISH.problem.map((p) => ({ ...p, text: { en: p.text.en, es: p.text.en }, work: { en: p.work.en, es: p.work.en }, hints: { en: p.hints.en, es: p.hints.en }, solution: { en: p.solution.en, es: p.solution.en } })) },
    [], {});
  assert.deepEqual(biDiff.formats, [
    { lang: "en", name: "English", sample: "1,234.5" },
    { lang: "es", name: "Español", sample: "1.234,5" },
  ]);
  const biRev = V.page({ ...ENGLISH, langs: ["es", "en"], numbers: { es: { decimal: ",", thousands: " " } }, title: { en: "T", es: "T" },
    example: { ...ENGLISH.example, text: { en: "2 + 3?", es: "¿2 + 3?" }, steps: { en: ["A", "{}"], es: ["A", "{}"] } },
    problem: ENGLISH.problem.map((p) => ({ ...p, text: { en: p.text.en, es: p.text.en }, work: { en: p.work.en, es: p.work.en }, hints: { en: p.hints.en, es: p.hints.en }, solution: { en: p.solution.en, es: p.solution.en } })) },
    [], {});
  assert.deepEqual(biRev.formats, [
    { lang: "es", name: "Español", sample: "1\u00a0234,5" },
    { lang: "en", name: "English", sample: "1,234.5" },
  ]);
  const biSame = V.page({ ...ENGLISH, langs: ["en", "es"], title: { en: "T", es: "T" },
    example: { ...ENGLISH.example, text: { en: "2 + 3?", es: "¿2 + 3?" }, steps: { en: ["A", "{}"], es: ["A", "{}"] } },
    problem: ENGLISH.problem.map((p) => ({ ...p, text: { en: p.text.en, es: p.text.en }, work: { en: p.work.en, es: p.work.en }, hints: { en: p.hints.en, es: p.hints.en }, solution: { en: p.solution.en, es: p.solution.en } })) },
    [], {});
  assert.equal(biSame.formats, undefined);
  assert.equal(V.page(ENGLISH, [], {}).formats, undefined);
});

test("orientation, book styles, frames, chapter opener pages, custom CSS and custom layout.js customize layout cleanly", () => {
  const TINY_PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgAAIAAAUAAen63NgAAAAASUVORK5CYII=";
  // Regular worksheet supports landscape orientation and custom CSS.
  const wsCss = P.sheetCss(P.themeOf(ENGLISH), "letter", { orientation: "landscape", css_text: ".kit-sheet .say { color: #222; }" });
  assert.match(wsCss, /@page \{ size: letter landscape;/);
  assert.match(wsCss, /@media print \{ \.kit-sheet \.foot \{ break-before: avoid;/);
  assert.ok(wsCss.includes(".kit-sheet[data-kind=key] .note { break-inside: avoid; }"));
  assert.ok(wsCss.includes(".kit-sheet[data-kind=key]:not(.one-per-page) .note { margin-top: .02in; }"));
  assert.ok(wsCss.includes(".kit-sheet[data-kind=key]:not(.one-per-page) .foot { margin-top: 0; }"));
  assert.ok(wsCss.includes(".kit-sheet[data-kind=key]:not(.one-per-page) ol.problems > li.problem:last-child { padding-bottom: .1in; }"));
  assert.match(wsCss, /max-width: 11in;/);
  assert.ok(wsCss.includes(".kit-sheet .say { color: #222; }"));
  assert.ok(sheet("en", { ...ENGLISH, layout: { orientation: "landscape" } }).includes("landscape"));

  // Book with landscape, storybook style, double frame, chapter opener pages, and 6-up answers.
  const bookPack = {
    grade: "K", sheet: "book", paper: "letter", langs: ["en"], citations: cites(["MA.K.NSO.1.1"], [], {}, { one: [{ code: "MA.K.NSO.1.1" }] }),
    title: { en: "Landscape Book" },
    layout: { orientation: "landscape", style: "storybook", frame: "rounded", chapter_pages: true, answers_per_page: 6 },
    chapter: [{ id: "one", title: { en: "Chapter One" }, art: { image: TINY_PNG, alt: { en: "Chap art" } } }],
    problem: [{ id: "p1", chapter: "one", answer: "3", check: "return figure.objects;", figure: { objects: 3, as: "apple" },
      art: { image: TINY_PNG, alt: { en: "Scene" } }, story: { en: "A story." }, text: { en: "Count." } }]
  };
  const rendered = P.worksheet(bookPack, "en");
  assert.ok(rendered.includes("book style-storybook frame-rounded landscape"));
  assert.ok(rendered.includes('class="page chapter-opener" data-chapter="one"'));
  assert.ok(rendered.includes("chapter-art-image"));
  assert.ok(rendered.includes("with-art art-left"), "landscape defaults art_position to left");
  assert.ok(rendered.includes('style="--ans-cols: 3; --ans-rows: 2"'));
  const bookCss = P.sheetCss(P.themeOf(bookPack), "letter", bookPack.layout);
  assert.match(bookCss, /width: 11in; max-width: 100%; height: 8\.5in;/);
  assert.match(bookCss, /height: 7\.6in;/);

  // Custom layout.js receives verified model & kit helpers, supports custom pages + scoped CSS, and blocks unsafe CSS.
  const custom = P.worksheet(bookPack, "en", undefined, {
    layout(book, kit) {
      assert.equal(book.orientation, "landscape");
      assert.equal(book.items.length, 1);
      assert.ok(book.items[0].fitFigure().includes("<svg"));
      return {
        className: "my-custom-book",
        css: ".my-custom-book .custom-card { border: 2px solid #5B3A8C; }",
        pages: [
          kit.cover(),
          kit.page('<div class="custom-card">' + book.items[0].text + book.items[0].fitFigure(6, 5) + "</div>", "activity-custom", { problemId: book.items[0].id }),
          kit.answers(4)
        ]
      };
    }
  });
  assert.ok(custom.includes("my-custom-book"));
  assert.ok(custom.includes("<style>.my-custom-book .custom-card { border: 2px solid #5B3A8C; }</style>"));
  assert.ok(custom.includes('class="page activity-custom" data-problem="p1"'));
  assert.ok(custom.includes('style="--ans-cols: 2; --ans-rows: 2"'));
  assert.throws(() => P.worksheet(bookPack, "en", undefined, { layout() { return { html: "<section class='page'></section>", css: "@import url('https://x');" }; } }), /disallowed directive/);
  assert.throws(() => P.worksheet(bookPack, "en", undefined, { layout() { return ""; } }), /must return an HTML string/);
});

test("one_per_page, work_space, numbered multi-examples and clickable standard links work on worksheet and key", () => {
  const URL_BENCH = "https://cpalmsmediaprod.blob.core.windows.net/uploads/docs/standards/best/ma/mathbeststandardsfinal.pdf#page=80";
  const URL_MTR = "https://cpalmsmediaprod.blob.core.windows.net/uploads/docs/standards/best/ma/mathbeststandardsfinal.pdf#page=14";
  const pack = {
    ...ENGLISH,
    citations: cites(["MA.4.FR.2.2"], ["MA.K12.MTR.2.1"], { "MA.4.FR.2.2": URL_BENCH, "MA.K12.MTR.2.1": URL_MTR }),
    example: [ENGLISH.example, ENGLISH.example],
    layout: { one_per_page: true, work_space: "blank" }
  };
  const ws = P.worksheet(pack, "en");
  assert.ok(ws.includes("one-per-page work-blank"));
  assert.ok(ws.includes("Show your work in the space under each problem."));
  assert.ok(!ws.includes("in the grid"));
  assert.ok(ws.includes("Here's how · 1") && ws.includes("Here's how · 2"));
  assert.ok(ws.includes('<section class="ws-page ws-intro">'));
  assert.equal((ws.match(/class="page-run"/g) || []).length, 2);
  assert.equal((ws.match(/class="work work-blank"/g) || []).length, 2);
  assert.equal((ws.match(/<footer class="foot">/g) || []).length, 3, "intro page + 1 footer per problem page");
  assert.ok(ws.includes('<a class="cite-link" href="' + URL_BENCH + '" target="_blank" rel="noopener">MA.4.FR.2.2</a>'));
  assert.ok(ws.includes('<a class="cite-link" href="' + URL_MTR + '" target="_blank" rel="noopener">MA.K12.MTR.2.1</a>'));

  const k = P.answerKey(pack, "en");
  assert.ok(k.includes("one-per-page"));
  assert.ok(k.includes('<section class="ws-page key-intro">'));
  assert.equal((k.match(/class="page-run"/g) || []).length, 2);
  assert.ok(k.includes('<a class="cite-link" href="' + URL_BENCH + '" target="_blank" rel="noopener">MA.4.FR.2.2</a>'));
  assert.ok(k.includes('<a class="cite-link" href="' + URL_MTR + '" target="_blank" rel="noopener">MA.K12.MTR.2.1</a>'));

  const noWork = P.worksheet({ ...ENGLISH, layout: { work_space: "none" } }, "en");
  assert.ok(!noWork.includes('class="work'));
  const lined = P.worksheet({ ...ENGLISH, layout: { work_space: "lined" } }, "en");
  assert.ok(lined.includes('class="work work-lined"'));
  assert.ok(!P.worksheet({ ...ENGLISH, citations: cites(["BAD"], [], { BAD: "javascript:alert(1)" }) }, "en").includes("javascript:"));
});

test("answer key suppresses the universal program-checked claim whenever any open task or open multipart part exists", () => {
  const enConfirmed = "Every answer on this key was worked out by a program";
  const esConfirmed = "Un programa calculó y comprobó cada respuesta de esta clave";
  const enReminder = "The wording of the problems and the steps of each solution were not checked by a program. Read each one before you hand it out.";
  const esReminder = "Ningún programa revisó la redacción de los problemas ni los pasos de cada solución. Lea cada uno antes de entregarlo.";
  const htConfirmed = "Yon pwogram verifye chak repons.";
  const htReminder = "Li redaksyon ak etap yo anvan ou bay li.";
  const enNotChecked = "No program can check this one. Read the student's thinking.";
  const esNotChecked = "Ningún programa puede revisar esta respuesta. Lea el razonamiento del estudiante.";
  const htNotChecked = "Pa gen pwogram ki verifye sa.";

  // Fully checked keys keep localized confirmed notice in en, es, both, and custom language (ht).
  assert.ok(key("en").includes(enConfirmed));
  assert.ok(key("es").includes(esConfirmed));
  const checkedBoth = key("both");
  assert.ok(checkedBoth.includes(enConfirmed) && checkedBoth.includes(esConfirmed));
  assert.ok(key("ht", HAITIAN).includes(htConfirmed));

  // 100% open packs suppress both confirmed and mixed reminder while preserving per-item notChecked (including one_per_page).
  const openOnly = { ...PACK, example: false, problem: [OPEN] };
  for (const [mode, confirmed, reminder, notChecked] of [
    ["en", enConfirmed, enReminder, enNotChecked],
    ["es", esConfirmed, esReminder, esNotChecked],
  ]) {
    const k = key(mode, openOnly);
    assert.ok(!k.includes(confirmed), mode);
    assert.ok(!k.includes(reminder), mode);
    assert.ok(k.includes(notChecked), mode);
  }
  const openBoth = key("both", openOnly);
  assert.ok(!openBoth.includes(enConfirmed) && !openBoth.includes(esConfirmed));
  assert.ok(!openBoth.includes(enReminder) && !openBoth.includes(esReminder));
  assert.ok(openBoth.includes(enNotChecked) && openBoth.includes(esNotChecked));

  const openOnePerPage = key("en", { ...openOnly, layout: { one_per_page: true } });
  assert.ok(!openOnePerPage.includes(enConfirmed) && !openOnePerPage.includes(enReminder));
  assert.ok(openOnePerPage.includes(enNotChecked));

  // All-open multipart problem suppresses both confirmed and mixed reminder.
  const multiAllOpen = {
    ...PACK,
    problem: [{
      id: "ao1",
      level: "practice",
      text: { en: "Explain both.", es: "Explica ambos." },
      work: { en: "Show work.", es: "Muestra trabajo." },
      hints: { en: ["A.", "B.", "C."], es: ["A.", "B.", "C."] },
      solution: { en: ["Done."], es: ["Listo."] },
      part: [
        { id: "ao1.a", open: true, text: { en: "First.", es: "Primero." }, look_for: { en: ["One."], es: ["Uno."] } },
        { id: "ao1.b", open: true, text: { en: "Second.", es: "Segundo." }, look_for: { en: ["Two."], es: ["Dos."] } },
      ],
    }],
  };
  const allOpenMultiKey = key("both", multiAllOpen);
  assert.ok(!allOpenMultiKey.includes(enConfirmed) && !allOpenMultiKey.includes(esConfirmed));
  assert.ok(!allOpenMultiKey.includes(enReminder) && !allOpenMultiKey.includes(esReminder));

  const openHt = {
    ...HAITIAN,
    example: false,
    words: { ht: { ...HAITIAN.words.ht, lookFor: "Sa pou w chèche", notChecked: htNotChecked } },
    problem: [{ ...OPEN, text: { ht: "Eksplike." }, look_for: { ht: ["Yon bagay."] }, work: { ht: "Ekri." }, hints: { ht: ["A.", "B.", "C."] } }],
  };
  const openHtKey = key("ht", openHt);
  assert.ok(!openHtKey.includes(htConfirmed));
  assert.ok(openHtKey.includes(htNotChecked));

  // Mixed custom-language pack works both without and with optional confirmedMixed.
  const mixedHtBase = {
    ...HAITIAN,
    words: { ht: { ...HAITIAN.words.ht, lookFor: "Sa pou w chèche", notChecked: htNotChecked } },
    problem: [
      HAITIAN.problem[0],
      { ...OPEN, text: { ht: "Eksplike." }, look_for: { ht: ["Yon bagay."] }, work: { ht: "Ekri." }, hints: { ht: ["A.", "B.", "C."] } },
    ],
  };
  const mixedHtNoReminder = key("ht", mixedHtBase);
  assert.ok(!mixedHtNoReminder.includes(htConfirmed));
  assert.ok(mixedHtNoReminder.includes(htNotChecked));
  const mixedHtWithReminder = key("ht", { ...mixedHtBase, words: { ht: { ...mixedHtBase.words.ht, confirmedMixed: htReminder } } });
  assert.ok(!mixedHtWithReminder.includes(htConfirmed));
  assert.ok(mixedHtWithReminder.includes(htReminder));

  // Mixed packs (checked + open) suppress confirmed AND keep the wording/steps reminder + notChecked.
  for (const [mode, confirmed, reminder, notChecked] of [
    ["en", enConfirmed, enReminder, enNotChecked],
    ["es", esConfirmed, esReminder, esNotChecked],
  ]) {
    const k = key(mode, withOpen);
    assert.ok(!k.includes(confirmed), mode);
    assert.ok(k.includes(reminder), mode);
    assert.ok(k.includes(notChecked), mode);
  }
  const mixedBoth = key("both", withOpen);
  assert.ok(!mixedBoth.includes(enConfirmed) && !mixedBoth.includes(esConfirmed));
  assert.ok(mixedBoth.includes(enReminder) && mixedBoth.includes(esReminder));
  assert.ok(mixedBoth.includes(enNotChecked) && mixedBoth.includes(esNotChecked));

  // Multipart problem where parent is NOT open but one sub-part is open suppresses confirmed AND keeps reminder.
  const multiWithOpenPart = {
    ...PACK,
    problem: [
      {
        id: "m1",
        level: "practice",
        text: { en: "Use the fraction.", es: "Usa la fracción." },
        work: { en: "Show work.", es: "Muestra trabajo." },
        hints: { en: ["A.", "B.", "C."], es: ["A.", "B.", "C."] },
        solution: { en: ["Done: {}."], es: ["Listo: {}."] },
        part: [
          {
            id: "m1.a",
            answer: "1/2",
            check: "return F(1, 2);",
            text: { en: "Compute half.", es: "Calcula la mitad." },
          },
          {
            id: "m1.b",
            open: true,
            text: { en: "Explain why.", es: "Explica por qué." },
            look_for: { en: ["Gives a reason."], es: ["Da una razón."] },
          },
        ],
      },
    ],
  };
  for (const [mode, confirmed, reminder, notChecked] of [
    ["en", enConfirmed, enReminder, enNotChecked],
    ["es", esConfirmed, esReminder, esNotChecked],
  ]) {
    const k = key(mode, multiWithOpenPart);
    assert.ok(!k.includes(confirmed), mode);
    assert.ok(k.includes(reminder), mode);
    assert.ok(k.includes(notChecked), mode);
  }
  const multiBoth = key("both", multiWithOpenPart);
  assert.ok(!multiBoth.includes(enConfirmed) && !multiBoth.includes(esConfirmed));
  assert.ok(multiBoth.includes(enReminder) && multiBoth.includes(esReminder));
  assert.ok(multiBoth.includes(enNotChecked) && multiBoth.includes(esNotChecked));
});

test("view.js keyNote and allOk match whether tasks are checked, mixed, open, or open multipart", () => {
  const V = require("../view.js");
  const enKeyAll = "Every answer here was worked out by code and matched when this page was built.";
  const enAllOk = "Every answer was worked out by code and matched.";
  const esKeyAll = "Un programa calculó y comprobó cada respuesta al crear esta página.";
  const esAllOk = "Un programa calculó y comprobó cada respuesta.";

  const okResults = (pack) => pack.problem.map((p) => ({ id: p.id, ok: true, ...(p.open ? { open: true } : {}) }));
  const doubtResults = (pack) => pack.problem.map((p, i) => ({ id: p.id, ok: true, ...(p.open ? { open: true } : {}), ...(i === 0 ? { doubts: ["check me"] } : {}) }));

  // 100% checked pack keeps universal notes in en, es, and both.
  const checkedView = V.page(PACK, okResults(PACK), {});
  assert.ok(checkedView.modes.en.key.includes(enKeyAll));
  assert.ok(checkedView.modes.en.checks.includes(enAllOk));
  assert.ok(checkedView.modes.es.key.includes(esKeyAll));
  assert.ok(checkedView.modes.es.checks.includes(esAllOk));
  assert.ok(checkedView.modes.both.key.includes(enKeyAll));
  assert.ok(checkedView.modes.both.checks.includes(enAllOk));

  // 100% open pack uses keyNoteOpen / allOkOpen and omits universal claims.
  const openOnly = { ...PACK, example: false, problem: [OPEN] };
  const openView = V.page(openOnly, okResults(openOnly), {});
  assert.ok(openView.modes.en.key.includes("No answer on this key was checked by code. Read the student's thinking."));
  assert.ok(openView.modes.en.checks.includes("All tasks on this page are open: no answer was checked by code."));
  assert.ok(!openView.modes.en.key.includes(enKeyAll) && !openView.modes.en.checks.includes(enAllOk));
  assert.ok(openView.modes.es.key.includes("Ningún programa revisó las respuestas de esta clave. Lea el razonamiento del estudiante."));
  assert.ok(openView.modes.es.checks.includes("Todas las tareas de esta página son abiertas: ningún programa comprobó ninguna respuesta."));
  assert.ok(!openView.modes.es.key.includes(esKeyAll) && !openView.modes.es.checks.includes(esAllOk));
  assert.ok(openView.modes.both.key.includes("No answer on this key was checked by code."));
  assert.ok(!openView.modes.both.key.includes(enKeyAll) && !openView.modes.both.checks.includes(enAllOk));

  // Mixed pack (checked + open) uses keyNoteMixed / allOkMixed and preserves lookKey on doubts.
  const mixedView = V.page(withOpen, okResults(withOpen), {});
  assert.ok(mixedView.modes.en.key.includes("Checked answers on this key were worked out by code when this page was built. Open tasks were not checked by code"));
  assert.ok(mixedView.modes.en.checks.includes("Every checked answer was worked out by code and matched. Open tasks have no answer to check."));
  assert.ok(!mixedView.modes.en.key.includes(enKeyAll) && !mixedView.modes.en.checks.includes(enAllOk));
  assert.ok(mixedView.modes.es.key.includes("Un programa calculó las respuestas comprobadas de esta clave al crear esta página. Ningún programa revisó las tareas abiertas"));
  assert.ok(mixedView.modes.es.checks.includes("Un programa calculó y comprobó cada respuesta comprobable. Las tareas abiertas no tienen respuesta para comprobar."));
  assert.ok(!mixedView.modes.es.key.includes(esKeyAll) && !mixedView.modes.es.checks.includes(esAllOk));
  assert.ok(mixedView.modes.both.key.includes("Open tasks were not checked by code"));
  assert.ok(!mixedView.modes.both.key.includes(enKeyAll));

  const mixedDoubt = V.page(withOpen, doubtResults(withOpen), {});
  assert.ok(mixedDoubt.modes.en.key.includes("kit-sheet-note kit-look"));
  assert.ok(mixedDoubt.modes.en.key.includes("Look again before you use this key."));

  // Multipart problem with one checked part and one open sub-part uses keyNoteMixed / allOkMixed.
  const multiWithOpenPart = {
    ...PACK,
    problem: [{
      id: "m1", level: "practice",
      text: { en: "Use the fraction.", es: "Usa la fracción." },
      work: { en: "Show work.", es: "Muestra trabajo." },
      hints: { en: ["A.", "B.", "C."], es: ["A.", "B.", "C."] },
      solution: { en: ["Done: {}."], es: ["Listo: {}."] },
      part: [
        { id: "m1.a", answer: "1/2", check: "return F(1, 2);", text: { en: "Compute half.", es: "Calcula la mitad." } },
        { id: "m1.b", open: true, text: { en: "Explain why.", es: "Explica por qué." }, look_for: { en: ["Gives a reason."], es: ["Da una razón."] } },
      ],
    }],
  };
  const multiView = V.page(multiWithOpenPart, [{ id: "m1.a", ok: true }, { id: "m1.b", ok: true, open: true }], {});
  assert.ok(multiView.modes.en.key.includes("Open tasks were not checked by code"));
  assert.ok(multiView.modes.en.checks.includes("Open tasks have no answer to check."));
  assert.ok(!multiView.modes.en.key.includes(enKeyAll) && !multiView.modes.en.checks.includes(enAllOk));
  assert.ok(multiView.modes.es.key.includes("Ningún programa revisó las tareas abiertas"));
  assert.ok(!multiView.modes.es.key.includes(esKeyAll) && !multiView.modes.es.checks.includes(esAllOk));
  assert.ok(multiView.modes.both.key.includes("Open tasks were not checked by code"));
  assert.ok(!multiView.modes.both.key.includes(enKeyAll));
});

test("visual-fixes-1: localized Spanish pattern answers, classic closing wrapper, book look_for on checked picture, and work_rows", () => {
  // H1: Spanish pattern key translates color/size/shape while English stays unchanged and SVG still draws blue square.
  const pat = {
    ...YOUNG,
    problem: [
      { ...YOUNG.problem[2], id: "next", answer: "blue square", check: "var p = figure.pattern; return p[p.indexOf('?') - 2];",
        figure: { pattern: ["red circle", "blue square", "red circle", "?"] } },
      { ...YOUNG.problem[2], id: "star", answer: "red star", check: "return 'red star';",
        figure: { pattern: ["red star", "blue circle", "?"] } },
      { ...YOUNG.problem[2], id: "small", answer: "small yellow triangle", check: "return 'small yellow triangle';",
        figure: { pattern: ["small yellow triangle", "red circle", "?"] } },
    ],
  };
  const esKey = key("es", pat);
  assert.ok(esKey.includes("Respuesta: cuadrado azul"), esKey);
  assert.ok(esKey.includes("Respuesta: estrella roja"), esKey);
  assert.ok(esKey.includes("Respuesta: triángulo amarillo pequeño"), esKey);
  assert.ok(esKey.includes("cuadrado azul") && !esKey.includes("blue square"), "no English answer on Spanish key");
  assert.ok(esKey.includes("c-blue"), "pattern SVG still draws blue square");
  const enKey = key("en", pat);
  assert.ok(enKey.includes("Answer: blue square"), enKey);
  const bothKey = key("both", pat);
  assert.ok(bothKey.includes("blue square / cuadrado azul"), bothKey);

  // H4(a): Classic layout attaches closing notice and footer inside the last <li class="problem">.
  const classicKey = key("en", PACK);
  assert.equal((classicKey.match(/<div class="sheet-close">/g) || []).length, 1);
  assert.ok(classicKey.indexOf('<div class="sheet-close">') < classicKey.lastIndexOf("</li>\n</ol>"), "closing sits inside last problem");
  assert.ok(classicKey.split('<div class="sheet-close">')[1].includes("worked out by a program"));
  assert.ok(classicKey.split('<div class="sheet-close">')[1].includes('<footer class="foot">'));
  const classicWs = sheet("en", PACK);
  assert.equal((classicWs.match(/<div class="sheet-close">/g) || []).length, 1);
  assert.ok(classicWs.indexOf('<div class="sheet-close">') < classicWs.lastIndexOf("</li>\n</ol>"));
  // One-per-page and drill keys stay unchanged.
  assert.ok(!key("en", { ...PACK, layout: { one_per_page: true } }).includes("sheet-close"));
  const drillPack = { grade: 4, sheet: "drill", minutes: 3, langs: ["en"], title: { en: "Facts" },
    problem: [{ id: "f1", answer: "6", check: "return 6;", text: { en: "2 × 3" } }] };
  assert.ok(!P.answerKey(drillPack, "en").includes("sheet-close"));

  // M12: Non-open book problem with look_for prints its look_for note in the answer grid.
  const bookWithLook = {
    ...BOOK,
    problem: [{
      id: "duck_place",
      answer: "4",
      check: "return 4;",
      figure: { pick: ["big cat", "big dog", "big bunny", "big duck"], mark: "circle" },
      text: { en: "Circle the duck. Is it first, second, third or fourth?", es: "Encierra el pato. ¿Es primero, segundo, tercero o cuarto?" },
      look_for: { en: ["The duck is fourth."], es: ["El pato es el cuarto."] },
    }],
  };
  const bEn = bookPages(sheet("en", bookWithLook));
  const bAns = bEn[bEn.length - 1].html;
  assert.ok(bAns.includes("The duck is fourth."), bAns);

  // L13: work_rows sets --space to work_rows * 0.25in on gridded worksheets.
  const tall = { ...PACK, problem: [{ ...PACK.problem[0], work_rows: 12 }] };
  assert.ok(sheet("en", tall).includes("--space: 3in"), "12 rows = 3in");
});

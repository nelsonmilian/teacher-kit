// The worksheet and the answer key, built as HTML from a pack, drawn in its theme.
// Math is left as LaTeX in <span class="tex" data-tex="..."> for the page to typeset (web/typeset.js); the plain
// text inside each span is what shows if typesetting is not possible. Runs under Node, where a page is drawn when it
// is built (src/check_answers.mjs --page), and in a browser for tests.
(function (root, factory) {
  var core = root.KitCore || (typeof require === "function" ? require("./core.js") : null);
  var api = factory(core,
                    root.KitThemes || (typeof require === "function" ? require("./themes.js") : null),
                    root.KitFigures || (typeof require === "function" ? require("./figures.js") : null),
                    root.KitPackRules || (core && core.PACK_RULES));
  if (typeof module === "object" && module.exports) { module.exports = api; }
  root.KitPages = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function (Core, Themes, Figures, PackRules) {
  "use strict";

  function indexSet(list) {
    var map = {};
    for (var i = 0; i < list.length; i++) { map[list[i]] = true; }
    return map;
  }
  var ANSWERS_PER_PAGE = PackRules.layout.answers_per_page;
  function allowedAnswersPerPage(n) { return typeof n === "number" && ANSWERS_PER_PAGE.indexOf(n) >= 0; }

  var SPACE = { practice: 1.5, stretch: 1.9, challenge: 2.5 };  // inches of grid to work in, by level
  var OPEN_SPACE = 3;   // and for an open problem, whatever its level: its answer is a drawing and sentences

  var WORDS = {
    en: {
      worksheet: "Worksheet", key: "Answer key", name: "Name", date: "Date", answer: "Answer", hint: "Hint",
      gap: "What this set works on", grade: "Grade {} content", highSchool: "High school content", kindergarten: "Kindergarten content",
      benchmarks: "Standards", standards: "Standards", practices: "Thinking and reasoning practices",
      solution: "One way to solve it", glance: "Answers at a glance", seePage: "See the page: {}", example: "Here's how", showWork: "Show your work:",
      directions: "Show your work in the grid under each problem.",
      language: "English", practice: "Practice", stretch: "Stretch", challenge: "Challenge", score: "Score", theme: "Classic", trap: "The gap gives",
      lookFor: "What to look for", notChecked: "No program can check this one. Read the student's thinking.",
      statement: "Statements", reason: "Reasons",
      proofChecked: "A program read each line of this proof and checked that it follows by its reason. A student's proof may take another way: read it.",
      explanation: "A program checked the answer, not the explanation. Read the student's thinking.",
      varies: "Answers vary. For example", forExample: "for example", about: "about {}", accept: "accept {low} to {high}",
      forAdult: "For the adult", preK: "Pre-K content",
      belongsTo: "This book belongs to", contents: "In this book", answers: "Answers",
      activity: "Activity card", goal: "What it practises", need: "You need", how: "What to do", ask: "Ask",
      watch: "Watch and listen for", easier: "To make it easier", harder: "To make it harder", minutes: "About {} minutes",
      materials: "To print", cutOut: "Cut along the dashed lines.", time: "Time: {} minutes", tries: "My scores", version: "Version {}",
      confirmed: "Every answer on this key was worked out by a program and matched when this page was built. " +
        "The wording of the problems and the steps of each solution were not checked by a program. Read each one before you hand it out.",
      confirmedMixed: "The wording of the problems and the steps of each solution were not checked by a program. Read each one before you hand it out."
    },
    es: {
      worksheet: "Hoja de trabajo", key: "Clave de respuestas", name: "Nombre", date: "Fecha", answer: "Respuesta",
      hint: "Pista", gap: "Lo que se practica en este conjunto", grade: "Contenido de grado {}",
      highSchool: "Contenido de bachillerato (high school)", kindergarten: "Contenido de kínder", language: "Español",
      practice: "Práctica", stretch: "Un paso más",
      challenge: "Reto", score: "Puntos", theme: "Clásico", trap: "El error da",
      benchmarks: "Estándares", standards: "Estándares", solution: "Una manera de resolverlo",
      practices: "Prácticas de pensamiento y razonamiento",
      glance: "Respuestas de un vistazo", seePage: "Ver en la página: {}", example: "Así se hace", showWork: "Muestra tu trabajo:", directions: "Muestra tu trabajo en la cuadrícula debajo de cada problema.",
      lookFor: "Qué buscar", notChecked: "Ningún programa puede revisar esta respuesta. Lea el razonamiento del estudiante.",
      statement: "Afirmaciones", reason: "Razones",
      proofChecked: "Un programa leyó cada línea de esta demostración y comprobó que se sigue de su razón. La demostración de un estudiante puede seguir otro camino: léala.",
      explanation: "Un programa revisó la respuesta, no la explicación. Lea el razonamiento del estudiante.",
      varies: "Las respuestas varían. Por ejemplo", forExample: "por ejemplo", about: "aproximadamente {}", accept: "se acepta de {low} a {high}",
      forAdult: "Para el adulto", preK: "Contenido de prekínder",
      belongsTo: "Este libro es de", contents: "En este libro", answers: "Respuestas",
      activity: "Tarjeta de actividad", goal: "Lo que se practica", need: "Necesita", how: "Qué hacer", ask: "Pregunte",
      watch: "Observe y escuche", easier: "Para hacerlo más fácil", harder: "Para hacerlo más difícil", minutes: "Unos {} minutos",
      materials: "Para imprimir", cutOut: "Recorte por las líneas punteadas.", time: "Tiempo: {} minutos", tries: "Mis puntajes", version: "Versión {}",
      confirmed: "Un programa calculó y comprobó cada respuesta de esta clave al crear esta página. " +
        "Ningún programa revisó la redacción de los problemas ni los pasos de cada solución. Lea cada uno antes de entregarlo.",
      confirmedMixed: "Ningún programa revisó la redacción de los problemas ni los pasos de cada solución. Lea cada uno antes de entregarlo."
    }
  };
  var BLANK_DIRECTIONS = {
    en: "Show your work in the space under each problem.",
    es: "Muestra tu trabajo en el espacio debajo de cada problema."
  };

  function esc(text) {
    return String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function texSpan(source, fallback, css) {
    return '<span class="tex' + (css ? " " + css : "") + '" data-tex="' + esc(source) + '">' + esc(fallback === undefined ? source : fallback) + "</span>";
  }
  // What shows of a piece of math if typesetting is not possible: 1 2/5 for a mixed number, never 12/5.
  function plainOf(tex) { return tex.replace(/(\d)\\frac/g, "$1 \\frac").replace(/\\frac\{(\d+)\}\{(\d+)\}/g, "$1/$2"); }
  // The same for an answer stated as math: 2√3 for 2\sqrt{3}, (1 + √5)/2 for \frac{1 + \sqrt{5}}{2}, 9π/2.
  function mathPlain(tex) { return Core.plainMath(tex); }
  // Text from a pack, made safe, with its math marked for typesetting. blanks: three or more underscores outside
  // the math become a line to write on.
  // asWritten: a/b among the words is not a fraction here, and stays as it is written.
  // lines: a new line in the words starts a new line on the page, and an empty line leaves a gap, so two plans to
  // compare or a list of clues stand one under the other as the pack wrote them.
  function rich(text, blanks, asWritten, lines) {
    return Core.segments(lines ? String(text).trim() : text, asWritten).map(function (part) {
      if ("tex" in part) { return texSpan(part.tex, plainOf(part.tex)); }
      var words = blanks ? esc(part.text).replace(/_{3,}/g, '<span class="fill"></span>') : esc(part.text);
      return lines ? words.replace(/[ \t]*\r?\n[ \t]*/g, "\n").replace(/\n{2,}/g, '<br><br>').replace(/\n/g, "<br>") : words;
    }).join("");
  }

  // A pack is in one language, or two shown side by side. English when it does not say.
  function languages(pack) { return pack.langs && pack.langs.length ? pack.langs : ["en"]; }
  // The languages a page shows: one of the pack's, or "both" for its two side by side.
  function languagesOf(pack, lang) {
    var all = languages(pack);
    if (lang === "both") {
      if (all.length !== 2) { throw new Error("Side by side needs two languages, and this pack has one: " + all[0] + "."); }
      return all;
    }
    if (all.indexOf(lang) < 0) { throw new Error(lang + " is not one of this pack's languages: this pack is in " + all.join(" and ") + "."); }
    return [lang];
  }
  // Words that only a sheet with an open problem prints. A pack in its own language gives them only if it has one.
  var FOR_OPEN = ["lookFor", "notChecked"];
  // And the words that only a problem whose answers vary prints, and only one whose answer is about right.
  var FOR_VARIES = ["varies", "forExample"], FOR_ABOUT = ["about", "accept"];
  // Every problem of a pack, and every part of one that has parts: each is asked on its own.
  function askedIn(pack) {
    var out = [];
    (pack.problem || []).forEach(function (problem) {
      out.push(problem);
      (Array.isArray(problem.part) ? problem.part : []).forEach(function (part) { out.push(part); });
    });
    return out;
  }
  // The parts of a problem that has them, each as a problem of its own, with its letter.
  function partsOf(problem) {
    return Array.isArray(problem.part) ? problem.part.map(function (part, at) { return Core.partOf(problem, at); }) : null;
  }
  // The worked examples of a pack: one, or two.
  function examplesOf(pack) { return [].concat(pack.example || []).filter(function (example) { return example && typeof example === "object"; }); }
  // The headings of an activity card, and the words on a page to print: only a pack with one needs them.
  var FOR_ACTIVITY = ["activity", "goal", "need", "how", "ask", "watch", "easier", "harder", "minutes"], FOR_MATERIAL = ["materials", "cutOut"];
  // The words only a book prints: the line on its cover for the child's name, the heading of its chapters, and the
  // heading of the answers at its back.
  var FOR_BOOK = ["belongsTo", "contents", "answers"];
  // Kindergarten has a name where the other grades have a number. A pack says "K", as Florida's codes do (MA.K);
  // the reference numbers it 0.
  function isKindergarten(grade) {
    var g = String(grade).trim().toUpperCase();
    return g === "K" || g === "0";
  }
  // Content for four-year-olds has a name too. A pack says "PK".
  function isPreK(grade) { return String(grade).trim().toUpperCase() === "PK"; }
  // A sheet for young children, who do not read yet: the pack says sheet = "young". Each activity is one direction
  // to read aloud and a large picture, and the child answers by doing: circling, drawing a line, writing one numeral.
  function isYoung(pack) { return pack.sheet === "young" || pack.sheet === "book"; }
  // A book for young children: the pack says sheet = "book". Its pages are a young sheet's activities, one to a page,
  // after a cover, each a moment of the book's story, and its answers are at the back.
  function isBook(pack) { return pack.sheet === "book"; }
  // Whether a young sheet prints a line for the adult: at its foot, or, in a book, inside its cover or on a page.
  function forAdult(pack) { return !!pack.for_adult || (isBook(pack) && (pack.problem || []).some(function (problem) { return !!problem.for_adult; })); }
  // A drill sheet: short facts the student already knows how to work out, done against the clock. The pack says
  // sheet = "drill", and minutes for the time it gives.
  function isDrill(pack) { return pack.sheet === "drill"; }
  // Every word a sheet prints in one language: the kit's own for en and es, the pack's [words.xx] for the rest.
  // Only a sheet with an open problem needs the words for one, only a kindergarten sheet the word for kindergarten,
  // only a pre-K sheet the word for pre-K, only a young sheet with a line for the adult the words that head it,
  // only a pack with a [[standard]] table the word that heads those, only a pack that cites practices the word that
  // heads them where their catalog has none in the language, and only a sheet
  // with a proof the words that head its table.
  function wordsFor(pack, l) {
    var own = (pack.words || {})[l] || {}, out = {};
    var asked = askedIn(pack), open = asked.some(function (problem) { return problem.open; });
    var looked = asked.some(function (problem) { return !problem.open && problem.look_for; });
    var explained = asked.some(function (problem) { return !problem.open && problem.look_for && !problem.varies; });
    var varies = asked.some(function (problem) { return problem.varies; });
    var about = asked.some(function (problem) { return problem.within !== undefined && problem.within !== null; });
    var proved = asked.some(function (problem) { return Array.isArray(problem.proof); });
    Object.keys(WORDS.en).forEach(function (key) {
      var word = own[key] !== undefined ? own[key] : (WORDS[l] || {})[key];
      if (typeof word !== "string" || !word) {
        if (key === "lookFor" && !open && !looked) { return; }
        if (key === "notChecked" && !open) { return; }
        if (key === "confirmedMixed") { return; }
        if (key === "seePage") { return; }
        if (key === "explanation" && !explained) { return; }
        if (FOR_VARIES.indexOf(key) >= 0 && !varies) { return; }
        if (FOR_ABOUT.indexOf(key) >= 0 && !about) { return; }
        if (key === "kindergarten" && !isKindergarten(pack.grade)) { return; }
        if (key === "preK" && !isPreK(pack.grade)) { return; }
        if (key === "forAdult" && !(isYoung(pack) && forAdult(pack))) { return; }
        if (FOR_BOOK.indexOf(key) >= 0 && !isBook(pack)) { return; }
        if (key === "standards" && !(pack.standard || []).length) { return; }
        if (key === "practices" && !citesPractices(pack)) { return; }
        if ((key === "time" || key === "tries") && !isDrill(pack)) { return; }
        if (key === "version" && !pack.version) { return; }
        if (["statement", "reason", "proofChecked"].indexOf(key) >= 0 && !proved) { return; }
        if (FOR_ACTIVITY.indexOf(key) >= 0 && !(pack.activity || []).length) { return; }
        if (FOR_MATERIAL.indexOf(key) >= 0 && !(pack.material || []).length) { return; }
        throw new Error("In " + l + ", the pack has no " + key + " word: give it in [words." + l + "].");
      }
      out[key] = word;
    });
    return out;
  }
  function languageName(pack, l) { return wordsFor(pack, l).language; }
  // A word that belongs to the theme (its name, a level, the score box), in one language: the theme's own if it has one.
  function themeWord(theme, pack, l, key) {
    var mine = key === "theme" ? theme.label : key === "score" ? theme.score : theme.levels[key];
    return (mine && mine[l]) || wordsFor(pack, l)[key];
  }
  // The page being made: how each of its pack's languages writes numbers, which of them run from right to left, and
  // the language being written at the moment. A page is made in one go, so this is set as it starts and holds until
  // it ends.
  var NOW = { numbers: null, right: {}, language: null, pack: null, young: false };
  // Languages written from right to left. A pack says so for any other in its words: [words.xx] direction = "rtl".
  var RIGHT_TO_LEFT = /^(ar|arc|ckb|dv|fa|he|iw|ks|nqo|prs|ps|sd|syr|ug|ur|yi)(-|$)/i;
  function runsRight(pack, l) {
    var own = ((pack.words || {})[l] || {}).direction;
    return own === "rtl" || (own !== "ltr" && RIGHT_TO_LEFT.test(l));
  }
  // Start a page: the pack with what it states made the kit's way, and the page's setting.
  function begin(pack, languages) {
    pack = Core.plainPack(pack);
    NOW = { numbers: pack.numbers || null, right: {}, language: languages[0], pack: pack, young: isYoung(pack) };
    languagesIn(pack).forEach(function (l) { if (runsRight(pack, l)) { NOW.right[l] = true; } });
    // Numbers on a picture are written the way the first language of the sheet writes them. A book is printed to be
    // coloured in: its things are drawn in outline, unless the pack is copied in colour.
    Figures.own(pack.things, Core.marksIn(NOW.numbers, languages[0]), pack.in_colour === true, isBook(pack) && pack.in_colour !== true);
    return pack;
  }
  function languagesIn(pack) { return pack.langs && pack.langs.length ? pack.langs : ["en"]; }
  // How the language being written writes numbers, where that is not the kit's way. language false: the kit's way.
  function marksNow(language) { return language === false ? null : Core.marksIn(NOW.numbers, language || NOW.language); }
  function dirOf(l) { return NOW.right[l] ? ' dir="rtl"' : ""; }
  // A number the page itself writes, such as the number of a problem, in the digits of the language it is written in.
  function counted(n, language) { return Core.localMarks(String(n), marksNow(language)); }
  // The whole sheet runs from right to left when its first language does.
  function sheetDir(languages) { return NOW.right[languages[0]] ? ' dir="rtl"' : ""; }
  function saying(l, pick) {
    var before = NOW.language;
    NOW.language = l;
    try { return pick(l); } finally { NOW.language = before; }
  }
  function inEach(languages, pick, tag, css, cellCss) {
    tag = tag || "p";
    var cells = languages.map(function (l) {
      return "<" + tag + ' lang="' + l + '"' + dirOf(l) + (cellCss ? ' class="' + cellCss + '"' : "") + ">" + saying(l, pick) + "</" + tag + ">";
    }).join("");
    return '<div class="cols' + (css ? " " + css : "") + '">' + cells + "</div>";
  }
  function both(languages, pick) { return languages.map(function (l) { return esc(saying(l, pick)); }).join(" / "); }

  function themeOf(pack) { return Themes.resolve(pack.theme); }

  // A value as the key prints it, in words and as math: the stated answer, or, given text, another worked-out
  // value such as a trap's.
  // language: the language it is printed in, which may write numbers its own way. false: the kit's way, for a
  // picture, which reads the answer as well as printing it.
  // said: the language whose answer this is, where the pack gives the answer in each: the one being written, if not said.
  function printed(problem, text, language, said) {
    problem = Core.inLanguage(problem, said || language || NOW.language);
    var marks = marksNow(language);
    // The form is what show_as says, or else the form the pack states the answer in: 0.75 stays a decimal and 40% a
    // percent. An answer that is text is printed as it is written, so a date such as 6/12 is not read as one half.
    // A trap's value may not fit the problem's form (9/4 is not an integer); then it is shown plainly.
    var form = Core.formOf(problem), raw = text === undefined ? problem.answer : text;
    var value = form === "text" ? String(raw).trim() : Core.parseAnswer(raw);
    // An answer with a letter, a root or π in it is stated as math, in LaTeX: it is typeset as it stands, with any
    // marks typed plainly in it (>=, 1/2, ×) made LaTeX first.
    // So is another value the checks worked out as math, such as what a gap gives, whatever form the answer has.
    var worked = text !== undefined && typeof value === "string" && /\\[A-Za-z{}]/.test(value);
    // label: the same on a picture, where nothing typesets it: its powers raised, x² + 5x + 6.
    if ((form === "math" || worked) && typeof value === "string") {
      return { shown: mathPlain(value), source: Core.tex(value, "math"), math: true, label: Core.labelMath(Core.tex(value, "math")) };
    }
    // A number written in LaTeX, \frac{28}{3}, is typeset as it stands where the answer is math. In any other form it
    // is the number, printed in that form, or else in the form it is written in.
    var coded = typeof value === "string" && form !== "text" ? Core.readCoded(value) : null;
    if (coded) { value = coded.value; }
    // Only real math is typeset. A plain number or word stays text, so it matches the type around it: 72° and $35
    // are plain.
    function real(source) { return /\\(frac|times|div|sqrt|cdot|overline)|[\^_]/.test(source.replace(/\^\\circ/g, "")); }
    // A list of numbers is printed item by item, each in the form the problem asks for or else as it is stated:
    // $1.25, $2.50 with their signs, 1/2, 3/4 stacked.
    var items = typeof value === "string" && form !== "text" ? Core.readItems(value) : null;
    if (items) {
      items.forEach(function (item) { item.style.marks = marks; });
      var sources = items.map(function (item) { return Core.showItem(item, form, true); });
      // Where the comma is the decimal mark, a list is set off with semicolons: 2,5; 3,5.
      var between = marks && marks.decimal === "," ? "; " : ", ";
      return { shown: items.map(function (item) { return Core.showItem(item, form, false); }).join(between), source: sources.join(between), math: sources.some(real) };
    }
    // A number is written the way this text writes it: its places, its commas, the sign of its money, its degree
    // sign, a fraction that is not in lowest terms.
    var style = {};
    if (typeof value !== "string" && !coded) { try { style = Core.readNumber(raw).style; } catch (error) { style = {}; } }
    style.marks = marks;
    try { Core.show(value, form, style); } catch (error) { form = undefined; }
    var shown = Core.show(value, form, style), source = Core.tex(value, form, style);
    return { shown: shown, source: source, math: real(source), number: typeof value === "string" ? undefined : value };
  }
  // A unit that is a sign stands against its number: 72°, 5′. A word stands a space off: 72 degrees.
  function withUnit(unit) { return unit ? (/^[°′″%]/.test(unit) ? "" : " ") + esc(unit) : ""; }
  // A problem's unit in one language. A pack gives one word, or a word for each count its language tells apart, as
  // { one = "hour", other = "hours" }: then 1 takes hour and 144 takes hours. The names are the ones a language's
  // plural rules go by (zero, one, two, few, many, other), and fraction is for a fraction below one written as a
  // fraction, which takes one where it is left out: 3/4 hour.
  // value: what is printed beside the unit, { number, shown }. With none, as beside a blank to write in, the unit is
  // the one for many, which gives nothing away.
  function unitOf(problem, language, value) {
    var unit = (problem.unit || {})[language];
    if (!unit || typeof unit === "string") { return unit || ""; }
    var other = unit.other || "", number = value && value.number;
    if (number === undefined || number === null) { return other; }
    var size = Math.abs(Number(number.n) / Number(number.d)), kind;
    if (/^-?\d+\/\d+$/.test(value.shown) && size < 1) {
      kind = unit.fraction !== undefined ? "fraction" : "one";
    } else {
      // 1.0 is said as a decimal is, 1.0 hours, so the places shown count.
      var places = (/\.(\d+)/.exec(value.shown.replace(/,/g, "")) || ["", ""])[1].length;
      try { kind = new Intl.PluralRules(language, { minimumFractionDigits: Math.min(places, 20) }).select(size); } catch (error) { kind = size === 1 && !places ? "one" : "other"; }
    }
    return unit[kind] !== undefined ? unit[kind] : other;
  }
  // text: another value to print the way this problem's answer is printed, such as what a gap gives. It is given in
  // each language where the checks worked it out in each.
  var ES_COLOURS = {
    red: ["rojo", "roja"], orange: ["naranja", "naranja"], yellow: ["amarillo", "amarilla"],
    green: ["verde", "verde"], blue: ["azul", "azul"], purple: ["morado", "morada"],
    pink: ["rosa", "rosa"], brown: ["marrón", "marrón"], gray: ["gris", "gris"],
    black: ["negro", "negra"], white: ["blanco", "blanca"]
  };
  var ES_SIZES = { small: ["pequeño", "pequeña"], big: ["grande", "grande"] };
  var ES_THINGS = {
    circle: ["círculo", 0], square: ["cuadrado", 0], rectangle: ["rectángulo", 0], oval: ["óvalo", 0], heart: ["corazón", 0],
    triangle: ["triángulo", 0], diamond: ["rombo", 0], trapezoid: ["trapecio", 0], pentagon: ["pentágono", 0],
    hexagon: ["hexágono", 0], octagon: ["octágono", 0], star: ["estrella", 1],
    sphere: ["esfera", 1], cube: ["cubo", 0], cone: ["cono", 0], cylinder: ["cilindro", 0],
    apple: ["manzana", 1], banana: ["plátano", 0], ball: ["pelota", 1], balloon: ["globo", 0],
    fish: ["pez", 0], cat: ["gato", 0], dog: ["perro", 0], bear: ["oso", 0], frog: ["rana", 1],
    duck: ["pato", 0], bug: ["bicho", 0], butterfly: ["mariposa", 1], car: ["carro", 0], boat: ["barco", 0],
    house: ["casa", 1], tree: ["árbol", 0], flower: ["flor", 1], leaf: ["hoja", 1], sun: ["sol", 0],
    moon: ["luna", 1], cup: ["taza", 1], cookie: ["galleta", 1], crayon: ["crayón", 0], paperclip: ["clip", 0]
  };
  function localizeThingAnswer(problem, language, text) {
    if (language !== "es" || !problem || !problem.figure || !Array.isArray(problem.figure.pattern)) { return text; }
    if (problem.figure.ask && problem.figure.ask !== "unit") { return text; }
    if (typeof problem.answer !== "string") { return text; }
    var items = String(text).split(",").map(function (raw) {
      var words = raw.trim().toLowerCase().split(/\s+/);
      if (!words.length) { return null; }
      var noun = ES_THINGS[words[words.length - 1]];
      if (!noun) { return null; }
      var gender = noun[1], colour = "", size = "";
      for (var i = 0; i < words.length - 1; i++) {
        if (ES_COLOURS[words[i]]) { colour = ES_COLOURS[words[i]][gender]; }
        else if (ES_SIZES[words[i]]) { size = ES_SIZES[words[i]][gender]; }
        else { return null; }
      }
      return [noun[0], colour, size].filter(Boolean).join(" ");
    });
    return items.some(function (one) { return one === null; }) ? text : items.join(", ");
  }
  function answerHtml(problem, language, text) {
    var mine = Core.inLanguage(problem, language);
    if (text && typeof text === "object") { text = text[mine.language || language] !== undefined ? text[mine.language || language] : text[Object.keys(text)[0]]; }
    var value = printed(mine, text, language), unit = unitOf(mine, language, value);
    var shown = value.math ? value.shown : localizeThingAnswer(mine, language, value.shown);
    var html = (value.math ? texSpan(value.source, value.shown) : esc(shown)) + withUnit(unit);
    // An answer that is about right is printed with the least and the greatest answer that is taken.
    if (text === undefined && mine.within !== undefined && mine.within !== null) { html = aboutHtml(mine, language, html); }
    // Where there are choices the key prints the letter of the one that is the answer, and of one a gap leads to.
    var letters = NOW.young || !Core.choicesOf(mine).length ? "" : Core.chosenLetters(mine, text);
    return (letters ? '<b class="letter">' + esc(letters) + "</b> " : "") + html;
  }
  // "about 900 (accept 850 to 950)": the stated answer, and how far from it an answer may be.
  function aboutHtml(problem, language, inner) {
    var words = NOW.pack ? wordsFor(NOW.pack, language) : WORDS.en, range, items = Core.readItems(problem.answer), one = null;
    try { range = Core.acceptedRange(problem); if (!items) { one = Core.readNumber(problem.answer); } } catch (error) { return inner; }
    var ends = range.map(function (end, at) {
      var like = items ? items[at] : one, form = problem.show_as || (like || {}).form, style = { marks: marksNow(language) };
      function shown(value) { try { return Core.show(value, form, style); } catch (error) { return Core.show(value, undefined, style); } }
      return words.accept.replace("{low}", shown(end.low)).replace("{high}", shown(end.high));
    });
    var about = words.about.split("{}");
    return esc(about[0]) + inner + esc(about.slice(1).join("")) + " (" + esc(ends.join("; ")) + ")";
  }
  // The checked answer alone, for a page that sets it into its own words, as a lesson plan's quick check does, with
  // its unit in the language given (the first the unit is in, if none is).
  function answerValue(problem, language) {
    var value = printed(problem), units = problem.unit && typeof problem.unit === "object" ? problem.unit : {};
    var said = language && units[language] !== undefined ? language : Object.keys(units)[0];
    return (value.math ? texSpan(value.source, value.shown) : esc(value.shown)) + (said ? withUnit(unitOf(problem, said, value)) : "");
  }
  // What writes a problem's own values into its text: its given numbers at {given.name}, and, where the checks
  // have run, what its check kept at {kept.name}. kept: what each problem's check kept, by the problem's id.
  function writer(problem, kept, id) {
    var key = id === undefined ? problem.id : id;
    // Where the pack gives the answer in each language, its check ran in each, and kept its values in each.
    // A word the problem gives in each language is the one in the language being written.
    function values() { return { given: Core.givenIn(problem.given, NOW.language), kept: (kept || {})[key + "@" + NOW.language] || (kept || {})[key] }; }
    function write(text) { return Core.fill(text, values(), marksNow()); }
    // The same, made safe and with its math marked for typesetting.
    write.rich = function (text, blanks) { return rich(write(text), blanks, datesIn(problem), true); };
    return write;
  }
  // A problem whose answer is text written like a fraction, as the date 6/12 is. In its words a/b is such text
  // too, 6/1 and 6/12, and is printed as written: stacked, a date would read as six over twelve.
  function datesIn(problem) { return Core.formOf(problem) === "text" && /^\d+\/\d+$/.test(String(problem.answer).trim()); }
  // One step of a solution. {} is where the answer goes: the key prints the checked answer there, marked, in the
  // form it prints it everywhere else.
  function solvedStep(step, problem) {
    function marked(key) {
      var value = answerAt(problem, key);
      if (!value) { return null; }
      var inMath = texSpan(value.source, value.shown, "checked");
      return { value: value, inMath: inMath, inText: value.math ? inMath : '<span class="checked">' + esc(value.shown) + "</span>" };
    }
    return Core.segments(step, datesIn(problem)).map(function (part) {
      if (!("tex" in part)) {
        return esc(part.text).replace(ANSWER_PLACES, function (all, key) { var found = marked(key); return found ? found.inText : all; });
      }
      // In math the answer is written as math, in place: \sqrt{} is the root of the answer. Math that ends "= {}",
      // the usual last line, has its answer cut off as its own piece so that it can be marked like one in the
      // words. The empty group left behind keeps the space after the equals sign.
      function inPlace(tex) {
        return tex.replace(/(\\[\s\S])|\{(?:answer\.([a-h1-9]))?\}/g, function (all, escaped, key) {
          if (escaped) { return escaped; }
          var found = marked(key);
          return found ? "{" + found.value.source + "}" : all;
        });
      }
      var last = /^([\s\S]*=)\s*\{(?:answer\.([a-h1-9]))?\}$/.exec(part.tex), end = last && marked(last[2]);
      if (!end) { return texSpan(inPlace(part.tex), plainOf(inPlace(part.tex))); }
      return texSpan(inPlace(last[1]) + " {}", plainOf(inPlace(last[1]))) + end.inMath;
    }).join("");
  }
  // Where a step prints a checked answer: {} is the whole answer, {answer.2} the second thing a list answer states,
  // and {answer.b} the answer of part (b) of a problem with parts.
  var ANSWER_PLACES = /\{(?:answer\.([a-h1-9]))?\}/g, HAS_ANSWER = /\{(?:answer\.[a-h1-9])?\}/;
  function answerAt(problem, key) {
    if (!key) { return Array.isArray(problem.part) ? null : printed(problem); }
    if (/\d/.test(key)) {
      if (Array.isArray(problem.part) || problem.open) { return null; }
      var mine = Core.inLanguage(problem, NOW.language), things = Core.itemsStated(mine.answer);
      return things.length < 2 || things[Number(key) - 1] === undefined ? null : printed(mine, things[Number(key) - 1]);
    }
    var at = Core.PART_LETTERS.indexOf(key);
    return Array.isArray(problem.part) && problem.part[at] && !problem.part[at].open ? printed(Core.partOf(problem, at)) : null;
  }

  function level(pack, theme, name, languages) {
    var filled = Core.LEVELS.indexOf(name) + 1, pips = "";
    for (var i = 0; i < 3; i++) { pips += '<i class="' + (i < filled ? "on" : "") + '"></i>'; }
    return '<span class="level"><span class="pips">' + pips + "</span>" + both(languages, function (l) { return themeWord(theme, pack, l, name); }) + "</span>";
  }

  function masthead(pack, theme, languages, kind) {
    var kicker = both(languages, function (l) { return wordsFor(pack, l)[kind]; });
    if (pack.grade !== undefined) { kicker += " · " + both(languages, function (l) { return gradeName(l, pack.grade, wordsFor(pack, l)); }); }
    // A pack with versions names the one this is, so a sheet and its key are kept together.
    if (pack.version) { kicker += " · " + both(languages, function (l) { return esc(wordsFor(pack, l).version.replace("{}", pack.version)); }); }
    var titles = languages.map(function (l) { return (pack.title || {})[l] || "Teacher Kit"; });
    var second = titles.length > 1 ? '<p class="title-2" lang="' + languages[1] + '"' + dirOf(languages[1]) + ">" + rich(titles[1]) + "</p>" : "";
    var bannerUri = (kind === "worksheet" || kind === "activity") ? Themes.dataImage(theme.banner) : "";
    var banner = bannerUri ? '\n<div class="banner"><img src="' + bannerUri + '" alt=""></div>' : "";
    return '<header class="masthead"><div class="titles"><p class="kicker">' + kicker + "</p>" +
      '<h1 lang="' + languages[0] + '"' + dirOf(languages[0]) + ">" + rich(titles[0]) + "</h1>" + second + "</div>" +
      '<div class="emblem">' + theme.emblem + "</div></header>\n" + theme.strip.replace(/>(\d+)</g, function (all, n) { return ">" + counted(n, languages[0]) + "<"; }) + banner;
  }

  // What a pack cites, grouped by framework, as pack_file.py resolved it from the standards catalogs: in each group
  // its standards and its practices, each with its heading in every language and its codes with their links. A group
  // with no heading is headed with the pack's own word for it.
  var LINK_URL = /^https:\/\/[^\s"'<>]+$/;
  function citeGroups(pack) {
    return pack && pack.citations && Array.isArray(pack.citations.groups) ? pack.citations.groups : [];
  }
  function citedIn(group, part) { return group[part] && Array.isArray(group[part].codes) ? group[part].codes : []; }
  function citesPractices(pack) { return citeGroups(pack).some(function (group) { return citedIn(group, "practices").length > 0; }); }
  // A group's heading in a language: the catalog's, or the pack's own word for it.
  function citeHeading(pack, group, part, l) {
    var heading = group[part] && group[part].heading;
    return heading && typeof heading[l] === "string" && heading[l] ? heading[l] : wordsFor(pack, l)[part === "standards" ? "benchmarks" : "practices"];
  }
  // Each cited code, standards then practices framework by framework, then each standard from a [[standard]] table by
  // its code, or by whose it is when it has none.
  function citedEntries(pack) {
    var out = [];
    citeGroups(pack).forEach(function (group) { out = out.concat(citedIn(group, "standards"), citedIn(group, "practices")); });
    return out.concat((pack.standard || []).map(function (given) { return { code: given.code || given.from }; }));
  }
  function cited(pack) { return citedEntries(pack).map(function (entry) { return entry.code; }); }
  function citeCode(pack, entry) {
    var href = entry && typeof entry.link === "string" && LINK_URL.test(entry.link) ? entry.link : "";
    return href ? '<a class="cite-link" href="' + esc(href) + '" target="_blank" rel="noopener">' + esc(entry.code) + "</a>" : esc(entry.code);
  }
  function citeJoin(pack, entries, sep) {
    return (entries || []).map(function (entry) { return citeCode(pack, entry); }).join(sep);
  }
  // A line for each framework's standards, and for its practices where wanted: its heading, then its codes.
  function citeLines(pack, languages, parts, css) {
    var lines = [];
    citeGroups(pack).forEach(function (group) {
      parts.forEach(function (part) {
        if (citedIn(group, part).length) {
          lines.push('<p class="' + css + '">' + both(languages, function (l) { return citeHeading(pack, group, part, l); }) + ": " +
            citeJoin(pack, citedIn(group, part), ", ") + "</p>");
        }
      });
    });
    return lines;
  }
  // What one chapter of a book cites, by code and link, as resolved.
  function chapterCites(pack, chapter) {
    var resolved = pack.citations && pack.citations.chapters && pack.citations.chapters[chapter.id];
    return Array.isArray(resolved) ? resolved : [];
  }
  function footer(pack, theme, languages) {
    return '<footer class="foot"><span>' + citeJoin(pack, citedEntries(pack), " · ") + "</span><span>Teacher Kit · " +
      both(languages, function (l) { return themeWord(theme, pack, l, "theme"); }) + "</span></footer>";
  }

  // The number in a row of choices that is the problem's answer, counted from 1; 0 if none is.
  function chosen(problem) {
    var answer = answerText(problem);
    return (problem.choices || []).map(String).indexOf(answer) + 1;
  }
  // What a young sheet needs of its pack: far less than the sheet for older children, which is the point of it.
  function requireYoung(pack, languages) {
    languages.forEach(function (l) { wordsFor(pack, l); });
    (pack.problem || []).forEach(function (problem) {
      languages.forEach(function (l) {
        if (!(problem.text || {})[l]) { throw new Error("Problem " + problem.id + " has no text in " + l + "."); }
        if (((problem.hints || {})[l] || []).length > 3) { throw new Error("Problem " + problem.id + " takes at most three hints in " + l + "."); }
      });
      if (!problem.open && !problem.figure) {
        throw new Error("Problem " + problem.id + " needs a picture: a young sheet shows what it asks about.");
      }
      if (!problem.open && problem.choices && !chosen(problem)) {
        throw new Error("Problem " + problem.id + ": none of its choices is its answer, " + answerText(problem) + ".");
      }
    });
  }

  // What a drill sheet needs of its pack: its words, and each fact in each language.
  function requireDrill(pack, languages) {
    languages.forEach(function (l) { wordsFor(pack, l); });
    (pack.problem || []).forEach(function (problem) {
      languages.forEach(function (l) { if (!(problem.text || {})[l]) { throw new Error("Problem " + problem.id + " has no text in " + l + "."); } });
    });
  }

  function requireWords(pack, languages) {
    if (isYoung(pack)) { return requireYoung(pack, languages); }
    if (isDrill(pack)) { return requireDrill(pack, languages); }
    languages.forEach(function (l) { wordsFor(pack, l); });
    // A sheet for trying a problem before being shown how has no worked example: its pack says example = false.
    var examples = examplesOf(pack);
    if (pack.example !== false && (!examples.length || examples.some(function (example) { return !example.text || !(example.steps || example.method); }))) {
      throw new Error("The pack needs a worked example: [example] with text and steps, so the worksheet shows what is wanted.");
    }
    examples.forEach(function (example) {
      languages.forEach(function (l) {
        if (!example.text[l]) { throw new Error("The worked example has no text in " + l + "."); }
        // Two methods side by side each have their own steps.
        var lists = Array.isArray(example.method) ? example.method.map(function (method) { return ((method || {}).steps || {})[l] || []; }) : [example.steps[l] || []];
        lists.forEach(function (steps) {
          if (steps.length < 2 || steps.length > 5) { throw new Error("The worked example needs two to five steps in " + l + "."); }
        });
      });
    });
    (pack.problem || []).forEach(function (problem) {
      languages.forEach(function (l) {
        if (!(problem.work || {})[l]) { throw new Error("Problem " + problem.id + " needs a work line in " + l + ": what work to show."); }
        if (!(problem.text || {})[l]) { throw new Error("Problem " + problem.id + " has no text in " + l + "."); }
        if (((problem.hints || {})[l] || []).length !== 3) { throw new Error("Problem " + problem.id + " needs three hints in " + l + "."); }
        var answered = Array.isArray(problem.part) ? problem.part.some(function (part) { return !part.open; }) : !problem.open && !problem.proof;
        if (answered && !(Array.isArray((problem.solution || {})[l]) && problem.solution[l].length)) {
          throw new Error("Problem " + problem.id + " needs a solution in " + l + ": one way to solve it, step by step, for the key.");
        }
      });
    });
  }

  // What work to show, under each problem's level tag.
  function workLine(pack, problem, languages) {
    var write = writer(problem);
    return inEach(languages, function (l) { return "<b>" + esc(wordsFor(pack, l).showWork) + "</b> " + write.rich(problem.work[l]); }, "p", "todo");
  }

  // A picture of a box, from its measurements: {box: [length, width, height], fill}, seen from the front, a little above
  // and to the right. fill says which unit cubes show: "empty" (the default), "layer" (the bottom layer) or "full".
  // A height of "?" is drawn dashed, its uprights and its top, and never a whole number of units tall, so nobody can
  // measure the answer off the page. A bracket beside it shows that the "?" is the height of the whole box.
  var UNIT = 24, DEEP = [0.5, 0.35], OPEN = 2.6;   // drawing units to a unit length; one unit back; how high "?" rises
  function boxFigure(figure) {
    if (!figure) { return ""; }
    var length = figure.box[0], width = figure.box[1], open = figure.box[2] === "?";
    var height = open ? OPEN : figure.box[2];
    var cubes = figure.fill === "full" ? height : figure.fill === "layer" ? 1 : 0;
    var side = open ? 44 : 34, over = 12, under = 30;           // room for the labels, and for the bracket beside a "?"
    var wide = (length + DEEP[0] * width) * UNIT, tall = (height + DEEP[1] * width) * UNIT;
    function round(v) { return Math.round(v * 100) / 100; }
    // x along the length, h up, d back.
    function at(x, h, d) { return [round(side + (x + DEEP[0] * d) * UNIT), round(over + tall - (h + DEEP[1] * d) * UNIT)]; }
    function face(css, corners) {
      return '<polygon class="' + css + '" points="' + corners.map(function (c) { return at(c[0], c[1], c[2]).join(","); }).join(" ") + '"/>';
    }
    function line(css, from, to) {
      var a = at(from[0], from[1], from[2]), b = at(to[0], to[1], to[2]);
      return '<line class="' + css + '" x1="' + a[0] + '" y1="' + a[1] + '" x2="' + b[0] + '" y2="' + b[1] + '"/>';
    }
    function label(text, point, dx, dy) { return '<text x="' + round(point[0] + dx) + '" y="' + round(point[1] + dy) + '">' + esc(text) + "</text>"; }

    var L = length, W = width, H = height, c = cubes, i;
    // Behind: the floor and the three edges that meet at the hidden back corner.
    var parts = [face("floor", [[0, 0, 0], [L, 0, 0], [L, 0, W], [0, 0, W]]),
      line("hidden", [0, 0, W], [L, 0, W]), line("hidden", [0, 0, W], [0, 0, 0]), line("hidden", [0, 0, W], [0, H, W])];
    if (c) {
      parts.push(face("front", [[0, 0, 0], [L, 0, 0], [L, c, 0], [0, c, 0]]), face("top", [[0, c, 0], [L, c, 0], [L, c, W], [0, c, W]]),
        face("side", [[L, 0, 0], [L, 0, W], [L, c, W], [L, c, 0]]));
      for (i = 1; i < L; i++) { parts.push(line("unit", [i, 0, 0], [i, c, 0]), line("unit", [i, c, 0], [i, c, W])); }
      for (i = 1; i < W; i++) { parts.push(line("unit", [0, c, i], [L, c, i]), line("unit", [L, 0, i], [L, c, i])); }
      for (i = 1; i < c; i++) { parts.push(line("unit", [0, i, 0], [L, i, 0]), line("unit", [L, i, 0], [L, i, W])); }
    }
    // In front: the edges you can see. A box of unknown height has its uprights and its top dashed.
    var upright = open ? "rise" : "edge";
    parts.push(line("edge", [0, 0, 0], [L, 0, 0]), line("edge", [L, 0, 0], [L, 0, W]),
      line(upright, [0, 0, 0], [0, H, 0]), line(upright, [L, 0, 0], [L, H, 0]), line(upright, [L, 0, W], [L, H, W]));
    parts.push(face(open ? "lid rise" : "lid", [[0, H, 0], [L, H, 0], [L, H, W], [0, H, W]]));
    if (open) {
      var foot = at(0, 0, 0), roof = at(0, H, 0), out = foot[0] - 10;
      parts.push('<path class="reach" d="M' + round(out + 5) + " " + foot[1] + " H" + round(out) + " V" + roof[1] + " H" + round(out + 5) + '"/>');
    }
    parts.push(label(L, at(L / 2, 0, 0), 0, 19), label(figure.box[2], at(0, H / 2, 0), open ? -22 : -16, 5), label(W, at(L, 0, W / 2), 15, 14));

    var boxWide = wide + 2 * side, boxTall = tall + over + under;
    return '<svg class="box-figure" viewBox="0 0 ' + round(boxWide) + " " + round(boxTall) + '" width="' + round(boxWide / UNIT * 0.27) +
      'in" role="img" aria-label="' + esc(figure.box.join(" \u00d7 ")) + '">' + parts.join("") + "</svg>";
  }

  // The picture a problem asks for, as { html, wide }: a box, or one of the kinds web/figures.js draws. null for none.
  // answer: on the key, the checked answer, which goes wherever the picture's labels have {}.
  // values: the problem's given numbers and, on the key, what its check kept, written wherever a label of the picture
  // has {given.name} or {kept.name}.
  // asked: on a worksheet, the answers the problem states, which its picture's label does not say.
  // A pack's alt, what the picture shows in words, is its label in place of the kit's.
  function picture(figure, languages, answer, values, asked) {
    if (!figure) { return null; }
    figure = Core.fillFigure(figure, values, marksNow(languages[0]));
    var alt = figure.alt, own = {};
    if (alt !== undefined) {
      Object.keys(figure).forEach(function (key) { if (key !== "alt") { own[key] = figure[key]; } });
      figure = own;
    }
    var made = figure.box && Figures.plainBox(figure) ? { html: boxFigure(figure), wide: false } : Figures.draw(figure, rich, languages, answer, asked);
    if (made && alt !== undefined) {
      var said = typeof alt === "string" ? alt : languages.map(function (l) { return alt[l]; }).filter(Boolean).join(" / ");
      made.html = made.html.replace(/^(<svg[^>]*? aria-label=")[^"]*"/, function (all, head) { return head + esc(said) + '"'; });
    }
    return made;
  }
  // Every answer a problem states, as text: its own and its parts', in each language it is stated in.
  function answersOf(problem) {
    var all = [];
    function add(answer) {
      if (typeof answer === "string" || typeof answer === "number") { all.push(String(answer)); }
      else if (Array.isArray(answer)) { answer.forEach(add); }
      else if (answer && typeof answer === "object") { Object.keys(answer).forEach(function (key) { add(answer[key]); }); }
    }
    add(problem.answer);
    (Array.isArray(problem.part) ? problem.part : []).forEach(function (part) { add(part.answer); });
    return all;
  }
  // A checked answer in words, as the key prints it: 1 2/5 for 7/5 shown as a mixed number. Written the kit's way:
  // a picture reads it, and writes it the sheet's way itself where a label holds it.
  function answerText(problem) { return printed(problem, undefined, false).shown; }
  // The same as a label of the key's picture holds it: math is written with its signs, a power raised.
  function answerLabel(problem) { var value = printed(problem, undefined, false); return value.label === undefined ? value.shown : value.label; }
  // The checked answer as the key's picture holds it: whole at {}, thing by thing at {answer.1} where it states
  // several, part by part at {answer.a} where the problem has parts, and in each language where the pack gives it in each.
  function answerOn(problem, languages) {
    function said(item, at) {
      var seen = [];
      languages.forEach(function (l) {
        var mine = Core.inLanguage(item, l), text = at === undefined ? undefined : Core.itemsStated(mine.answer)[at];
        if (at !== undefined && text === undefined) { return; }
        var value = printed(mine, text, false, l), label = value.label === undefined ? value.shown : value.label;
        if (seen.indexOf(label) < 0) { seen.push(label); }
      });
      return seen.join(" / ");
    }
    var parts = partsOf(problem), places = {};
    if (parts) {
      parts.forEach(function (part) { if (!part.open) { places[part.letter] = said(part); } });
      return { places: places };
    }
    var things = Core.itemsStated(Core.inLanguage(problem, languages[0]).answer);
    if (things.length > 1) { things.forEach(function (thing, at) { places[at + 1] = said(problem, at); }); }
    return { whole: said(problem), places: places };
  }

  // A drawing goes beside what the reader works with, so it adds little to the length of the printed sheet.
  // One too wide for that, such as a number line, goes above it, across the sheet.
  function beside(drawn, content, pictureAfter) {
    if (!drawn) { return content; }
    if (drawn.wide) { return '<div class="stacked">' + drawn.html + content + "</div>"; }
    return '<div class="beside">' + (pictureAfter ? content + drawn.html : drawn.html + content) + "</div>";
  }

  // A proof's table needs the width of the sheet to write in, so it goes under its picture.
  function underPicture(drawn, content) { return drawn ? '<div class="stacked">' + drawn.html + content + "</div>" : content; }

  // A solution a problem shows on the sheet, for the student to study, finish or correct.
  // finished: on the key, where the problem's key_steps, if it has them, show the blanks filled in or the mistake put right.
  function shownSteps(problem, languages, finished, kept) {
    var steps = finished && problem.key_steps || problem.steps, write = writer(problem, kept);
    if (!steps) { return ""; }
    return inEach(languages, function (l) {
      return steps[l].map(function (step) { return "<li>" + write.rich(step, true) + "</li>"; }).join("");
    }, "ol", "", "ex-steps shown");
  }

  // The worked examples: one or two problems like the ones below, each solved step by step, with its checked answer.
  function workedExamples(pack, languages, kept) {
    var list = examplesOf(pack);
    return list.map(function (example, at) {
      return workedExample(pack, example, at ? "example" + (at + 1) : "example", languages, kept, list.length > 1 ? at + 1 : 0);
    }).join("");
  }
  function workedExample(pack, ex, id, languages, kept, num) {
    var write = writer(ex, kept, id), body;
    // A step takes the checked answer at {}, as a step of a solution does.
    function step(text) { return "<li>" + (HAS_ANSWER.test(text) ? solvedStep(write(text), ex) : write.rich(text)) + "</li>"; }
    function answer(l) { return '<span class="ex-answer">' + esc(wordsFor(pack, l).answer) + ": " + answerHtml(ex, l) + "</span>"; }
    if (Array.isArray(ex.method)) {
      // Two methods side by side: the problem, then each way of solving it under its name, then the answer both reach.
      body = '<div class="ex-body">' + inEach(languages, function (l) { return '<span class="ex-text">' + write.rich(ex.text[l]) + "</span>"; }, "div") +
        '<div class="methods">' + ex.method.map(function (method) {
          return '<div class="method"><p class="method-name">' + both(languages, function (l) { return method.name[l]; }) + "</p>" +
            languages.map(function (l) {
              return '<ol class="ex-steps" lang="' + l + '"' + dirOf(l) + ">" + saying(l, function () { return method.steps[l].map(step).join(""); }) + "</ol>";
            }).join("") + "</div>";
        }).join("") + "</div>" + inEach(languages, answer, "div") + "</div>";
    } else {
      body = inEach(languages, function (l) {
        return '<span class="ex-text">' + write.rich(ex.text[l]) + '</span><ol class="ex-steps">' + ex.steps[l].map(step).join("") + "</ol>" + answer(l);
      }, "div");
    }
    var heading = both(languages, function (l) { return wordsFor(pack, l).example + (num ? " · " + counted(num, l) : ""); });
    return '<section class="example"><p class="label">' + heading + "</p>" + beside(picture(ex.figure, languages, undefined, { given: ex.given }), body, true) + "</section>";
  }

  // Where a student answers: the choices to circle, lettered, or a line to write on with its unit after it. An open
  // problem is answered in the space to work in, and one answered on its picture needs neither.
  function answerPlace(pack, problem, languages) {
    if (problem.open || problem.proof || marksPicture(problem)) { return ""; }
    if (Core.choicesOf(Core.inLanguage(problem, languages[0])).length) { return options(problem, languages) + typedBox(pack, problem, languages); }
    var unit = problem.unit ? both(languages, function (l) { return unitOf(problem, l); }) : "";
    return '<div class="answer-line">' + both(languages, function (l) { return wordsFor(pack, l).answer; }) +
      '<span class="blank"></span>' + (unit ? '<span class="unit">' + unit + "</span>" : "") + "</div>" + typedBox(pack, problem, languages);
  }
  // Answering on screen (tier 2 in docs/architecture-tiers.md) is drawn by web/onscreen_draw.js, which the build loads
  // only for a page built with --on-screen, and which plugs in here: the box under each answer, the sheet's classes
  // and its styles. No other sheet has any of it, and a pack that asks for it is not drawn without that file.
  var answering = null;
  function answerOnScreen(plug) {
    answering = plug({ esc: esc, writer: writer, solutionSteps: solutionSteps });
    return answering;
  }
  function onScreen(pack) {
    if (!pack || !pack.on_screen) { return null; }
    if (!answering) { throw new Error("A page to answer on screen is drawn with web/onscreen_draw.js, which was not loaded."); }
    return answering;
  }
  function typedBox(pack, item, languages) {
    var drawn = onScreen(pack);
    return drawn ? drawn.box(pack, item, languages) : "";
  }
  // The choices of a problem, lettered A, B, C. A choice that is a number or math is the same in every language, and
  // words are printed in each. finished: on the key, where the letter of each choice that is the answer is filled in.
  function options(problem, languages, finished) {
    var first = Core.inLanguage(problem, languages[0]), count = Core.choicesOf(first).length, items = [];
    var right = finished ? Core.chosenLetters(first).split(", ") : [];
    for (var at = 0; at < count; at++) {
      var letter = Core.CHOICE_LETTERS.charAt(at), seen = [];
      languages.forEach(function (l) {
        var html = saying(l, function () {
          var mine = Core.inLanguage(problem, l), value = printed(mine, Core.choicesOf(mine)[at], l);
          return value.math ? texSpan(value.source, value.shown) : esc(value.shown);
        });
        if (seen.indexOf(html) < 0) { seen.push(html); }
      });
      items.push("<li" + (right.indexOf(letter) >= 0 ? ' class="right"' : "") + '><span class="letter">' + letter + "</span><span>" + seen.join(" / ") + "</span></li>");
    }
    return '<ol class="options">' + items.join("") + "</ol>";
  }

  // The numbers of a list of steps, in the digits of a language that has its own.
  function listDigits(languages) {
    return languages.map(function (l) {
      var marks = marksNow(l);
      if (!marks || !marks.digits || !/^[A-Za-z-]+$/.test(l)) { return ""; }
      return "@counter-style kit-digits-" + l + " { system: numeric; symbols: " + marks.digits.map(function (digit) { return '"' + digit + '"'; }).join(" ") + "; }\n" +
        ".kit-sheet ol[lang=" + l + "], .kit-sheet [lang=" + l + "] ol { list-style-type: kit-digits-" + l + "; }";
    }).filter(Boolean).join("\n");
  }
  // The line at the top of a classic sheet's second page and each one after it: the title, a line for the student's
  // name on a worksheet, and the page's number, so loose sheets can be put back together. The browser writes it in
  // the paper's margin, so it takes no room from the problems; a browser that cannot leaves the margin empty. It is
  // written in the sheet's own styles because it is in the sheet's language.
  function runningLine(pack, languages, kind) {
    function css(text) { return '"' + String(text).replace(/[\\"<>\n\r]/g, function (c) { return "\\" + c.charCodeAt(0).toString(16) + " "; }) + '"'; }
    function word(key) { return languages.map(function (l) { return wordsFor(pack, l)[key]; }).join(" / "); }
    var title = languages.map(function (l) { return String((pack.title || {})[l] || "Teacher Kit").replace(/\\\((.+?)\\\)/g, function (all, tex) { return mathPlain(tex); }); }).join(" / ");
    var most = kind === "key" ? 80 : 56;
    if (title.length > most) { title = title.slice(0, most - 1).replace(/\s+\S*$/, "") + "…"; }
    // The name line follows the title in the same box, so a long title moves it along and never runs into it.
    title = kind === "key" ? word("key") + " · " + title : title + "\u00a0".repeat(6) + word("name") + " ______________________";
    var name = "kit-" + kind, look = " font: 600 8.5pt/1.2 Lexend, system-ui, sans-serif; color: #5B6470; vertical-align: bottom; padding-bottom: .13in; white-space: nowrap; ";
    return ".kit-sheet[data-kind=" + kind + "] { page: " + name + "; }\n@page " + name + " { margin-top: .58in;" +
      " @top-left { content: " + css(title) + ";" + look + "}" +
      ' @top-right { content: counter(page) " / " counter(pages);' + look + "} }\n" +
      "@page " + name + ":first { margin-top: .45in; @top-left { content: none; } @top-right { content: none; } }";
  }
  // The size of what a page of paper holds, in inches, for web/app.js to fit a classic sheet's problems to. With no
  // paper named, it is what both letter and A4 hold.
  function pageRoom(pack) {
    var flat = layoutOf(pack).orientation === "landscape", a4 = pack.paper === "a4", letter = pack.paper === "letter";
    var wide = flat ? (a4 ? 10.69 : 10) : letter ? 7.5 : 7.27, high = flat ? (letter ? 7.6 : 7.37) : a4 ? 10.79 : 10.1;
    return ' data-page="' + wide + " " + high + '"';
  }
  function page(theme, languages, kind, body, young, css, extraStyle) {
    var digits = listDigits(languages);
    var style = [digits, extraStyle || ""].filter(Boolean).join("\n");
    return '<article class="kit-sheet ' + (young ? "young " : "") + (css ? css + " " : "") + "theme-" + theme.name + " langs-" + languages.length + '" data-kind="' + kind +
      '"' + sheetDir(languages) + ' style="--languages: ' + languages.length + '">' + (style ? "<style>" + style + "</style>" : "") +
      '<div class="sheet">' + body + "</div></article>";
  }
  var WORK_SPACES = indexSet(PackRules.layout.work_spaces);
  var BOOK_STYLES = indexSet(PackRules.layout.book_styles);
  var BOOK_FRAMES = indexSet(PackRules.layout.book_frames);
  var ART_POSITIONS = indexSet(PackRules.layout.art_positions);
  var CSS_FORBIDDEN = /<\/\s*style|@import\b|javascript:|expression\s*\(|-moz-binding|behavior\s*:/i;
  var CSS_URL = /url\(\s*(?:(['"])([\s\S]*?)\1|([^)\s]+))\s*\)/gi;
  function safeCss(text) {
    if (!text || typeof text !== "string") { return ""; }
    if (text.length > 64000) { throw new Error("Custom CSS exceeds the 64 KB limit."); }
    if (CSS_FORBIDDEN.test(text)) { throw new Error("Custom CSS contains a disallowed directive."); }
    CSS_URL.lastIndex = 0;
    var match;
    while ((match = CSS_URL.exec(text)) !== null) {
      var target = String(match[2] !== undefined ? match[2] : match[3] || "").trim();
      if (target.charAt(0) !== "#" && !Themes.DATA_IMAGE.test(target)) {
        throw new Error("Custom CSS url() may only reference inline data:image URIs.");
      }
    }
    return text;
  }
  function layoutOf(pack) {
    var raw = (pack && typeof pack.layout === "object" && pack.layout) || {};
    var orientation = raw.orientation === "landscape" ? "landscape" : "portrait";
    var style = BOOK_STYLES[raw.style] ? raw.style : "classic";
    var frame = BOOK_FRAMES[raw.frame] ? raw.frame : (style === "storybook" ? "double" : "none");
    var pos = ART_POSITIONS[raw.art_position] ? raw.art_position : "auto";
    var resolvedPos = pos === "auto" ? (orientation === "landscape" ? "left" : "top") : pos;
    var perPage = allowedAnswersPerPage(raw.answers_per_page) ?
      raw.answers_per_page : (orientation === "landscape" ? 6 : 9);
    var workSpace = WORK_SPACES[raw.work_space] ? raw.work_space : "grid";
    return {
      orientation: orientation,
      one_per_page: raw.one_per_page === true,
      work_space: workSpace,
      style: style,
      frame: frame,
      art_position: resolvedPos,
      chapter_pages: raw.chapter_pages === true,
      answers_per_page: perPage,
      css_text: typeof raw.css_text === "string" ? raw.css_text : ""
    };
  }
  function sheetClasses(pack) {
    var cfg = layoutOf(pack), cls = [];
    var answers = onScreen(pack);
    if (answers) { cls = cls.concat(answers.classes(pack)); }
    if (cfg.orientation === "landscape") { cls.push("landscape"); }
    if (cfg.one_per_page) { cls.push("one-per-page"); }
    if (cfg.work_space !== "grid") { cls.push("work-" + cfg.work_space); }
    return cls.join(" ");
  }
  function orientClass(pack) { return layoutOf(pack).orientation === "landscape" ? "landscape" : ""; }

  // A drawing at another size: a young child's picture is drawn large, and the sheet never lets it run past its edge.
  // A ruler printed at its true size stays that size.
  function zoomed(drawn, zoom) {
    if (/^<svg class="figure [^"]*\blife\b/.test(drawn.html)) { return drawn.html; }
    return drawn.html.replace(/ width="([\d.]+)in"/, function (all, inches) { return ' width="' + Math.round(inches * zoom * 1000) / 1000 + 'in"'; });
  }
  var LARGE = 1.8, CHOICES = 1.25;
  // The choices under an activity, as things to pick from. answer: on the key, the checked answer, which is circled.
  function choices(problem, languages, zoom, finished) {
    if (!problem.choices || problem.open) { return ""; }
    return '<div class="choices">' + zoomed(Figures.draw({ pick: problem.choices }, rich, languages, finished ? String(chosen(problem)) : undefined), zoom) + "</div>";
  }
  // Whether the child answers on the picture itself, by marking, joining or drawing on it. Such a problem needs no
  // line or box to write its answer in.
  function marksPicture(problem) { return Figures.answeredOn(problem.figure); }
  // On a young sheet a child also answers on the picture by finishing it, as the key's own picture shows.
  function answeredOn(problem) { return !!problem.key_figure || marksPicture(problem); }
  // Whether the checked answer is places in the key's picture, such as "1, 3": the key shows it there, circled or
  // joined, and does not print it, because on its own it reads as a count.
  function shownOnPicture(problem) { return Figures.placed(problem.key_figure || problem.figure); }

  // The sheet for young children: under each number one direction, for an adult to read aloud, and a large picture.
  // The child circles a choice, writes one numeral in a box, or answers on the picture. An open activity with no
  // picture gets room to draw. A line at the foot tells the adult what the sheet practises and how to use it.
  function attachClosing(items, closingHtml) {
    if (!items.length || !closingHtml) { return items; }
    var out = items.slice(), last = out.length - 1;
    out[last] = out[last].replace(/<\/li>$/, '<div class="sheet-close">' + closingHtml + "</div></li>");
    return out;
  }
  function youngSheet(pack, languages, theme) {
    var who = '<section class="who"><div class="field">' + both(languages, function (l) { return wordsFor(pack, l).name; }) + '<span class="line"></span></div></section>';
    var itemList = pack.problem.map(function (problem, index) {
      var say = inEach(languages, function (l) { return writer(problem).rich(problem.text[l]); }, "p", "", "say");
      var drawn = picture(problem.figure, languages, undefined, { given: problem.given }, answersOf(problem)), unit = problem.unit ? both(languages, function (l) { return unitOf(problem, l); }) : "";
      var write = problem.open || problem.choices || answeredOn(problem) || Figures.writtenOn(problem.figure) ? "" :
        '<div class="write"><span class="box"></span>' + (unit ? '<span class="unit">' + unit + "</span>" : "") + "</div>";
      var act = drawn || write ? '<div class="act">' + (drawn ? zoomed(drawn, LARGE) : "") + write + "</div>" : "";
      return '<li class="problem"><span class="num">' + counted(index + 1) + '</span><div class="body">' + say + act +
        choices(problem, languages, CHOICES) + (problem.open && !drawn ? '<div class="draw"></div>' : "") + "</div></li>";
    });
    var adult = pack.for_adult ? inEach(languages, function (l) {
      return "<b>" + esc(wordsFor(pack, l).forAdult) + ":</b> " + rich(pack.for_adult[l] || "");
    }, "p", "for-adult") : "";
    var closing = adult + footer(pack, theme, languages);
    return page(theme, languages, "worksheet", masthead(pack, theme, languages, "worksheet") + who +
      '<ol class="problems">\n' + (itemList.length ? attachClosing(itemList, closing).join("\n") + "\n</ol>" : "</ol>" + closing), true, orientClass(pack));
  }

  // A book for young children, each of its pages a sheet of paper of its own. A cover, with the book's picture and a
  // line for the child's name; a page for the adult, with what the book is for and the page each chapter starts on;
  // then one activity to a page, each a moment of the book's story, with a line of the story to read first, the
  // direction, the picture drawn as large as the page lets it be, and a line for the adult at its foot; and last the
  // answers, each page shown finished as the key shows it. Its things are drawn in outline, to be coloured in.
  var BOOK_WIDE = 7.5, BOOK_WIDE_LANDSCAPE = 9.8, BOOK_MOST = 7, BOOK_CHOICES = 2.0;
  // A picture drawn as large as a page of the book lets it be, and never more than so many times its own size: a
  // small picture made huge only makes its lines thick. The page's height stops it too: see the styles.
  function fitted(drawn, wide, most) {
    if (!drawn || !drawn.html) { return ""; }
    if (/^<svg class="figure [^"]*\blife\b/.test(drawn.html)) { return drawn.html; }
    return drawn.html.replace(/ width="([\d.]+)in"/, function (all, inches) {
      return ' width="' + Math.round(Math.min(wide, inches * most) * 1000) / 1000 + 'in"';
    });
  }
  function figureWidth(drawn) {
    var m = drawn && drawn.html ? / width="([\d.]+)in"/.exec(drawn.html) : null;
    return m ? Number(m[1]) : 0;
  }
  function bookImage(spec, pack, languages, css) {
    if (!spec || !spec.image) { return ""; }
    var uri = Themes.dataImage((pack.in_colour !== true && spec.outline) ? spec.outline : spec.image);
    if (!uri) { return ""; }
    var alt = spec.alt === undefined ? "" : typeof spec.alt === "string" ? spec.alt :
      languages.map(function (l) { return spec.alt[l]; }).filter(Boolean).join(" / ");
    return '<img class="' + css + '" src="' + uri + '" alt="' + esc(alt) + '">';
  }
  function book(pack, languages, theme, kept, options) {
    var cfg = layoutOf(pack), isLandscape = cfg.orientation === "landscape";
    var wide = isLandscape ? BOOK_WIDE_LANDSCAPE : BOOK_WIDE;
    var chapters = pack.chapter || [], problems = pack.problem;
    function words(key) { return both(languages, function (l) { return esc(wordsFor(pack, l)[key]); }); }
    function line(table, css, tag) { return inEach(languages, function (l) { return rich((table || {})[l] || ""); }, tag || "p", "", css); }
    function startsOn(chapter) { for (var i = 0; i < problems.length; i++) { if (problems[i].chapter === chapter.id) { return i + 1; } } return 0; }
    var chapterModels = chapters.map(function (chapter, idx) {
      return {
        id: chapter.id,
        index: idx,
        number: counted(idx + 1),
        title: languages.map(function (l) { return rich(chapter.title[l] || ""); }).join(" / "),
        benchmarks: chapterCites(pack, chapter).map(function (entry) { return entry.code; }),
        cites: chapterCites(pack, chapter),
        startsOn: startsOn(chapter),
        art: bookImage(chapter.art, pack, languages, "chapter-art-image")
      };
    });
    function chapterById(id) {
      for (var i = 0; i < chapterModels.length; i++) { if (chapterModels[i].id === id) { return chapterModels[i]; } }
      return null;
    }
    var cover = pack.cover || {}, coverDrawn = cover.figure ? picture(cover.figure, languages) : null;
    var coverImg = bookImage(cover, pack, languages, "cover-image");
    var coverSvg = coverDrawn ? fitted(coverDrawn, wide, 5) : "";
    var coverArt = coverImg || coverSvg || '<div class="emblem">' + theme.emblem + "</div>";
    var coverTitles = languages.map(function (l) {
      return '<h1 lang="' + l + '"' + dirOf(l) + ">" + rich((pack.title || {})[l] || "") + "</h1>";
    }).join("");
    var coverSub = cover.subtitle ? line(cover.subtitle, "subtitle") : "";
    var items = problems.map(function (problem, index) {
      var chapter = chapterById(problem.chapter);
      var opens = !!(chapter && (index === 0 || problems[index - 1].chapter !== problem.chapter));
      var drawn = picture(problem.figure, languages, undefined, { given: problem.given }, answersOf(problem));
      var sceneArt = bookImage(problem.art, pack, languages, "page-art-image");
      var unit = problem.unit ? both(languages, function (l) { return unitOf(problem, l); }) : "";
      var write = problem.open || problem.choices || answeredOn(problem) || Figures.writtenOn(problem.figure) ? "" :
        '<div class="write"><span class="box"></span>' + (unit ? '<span class="unit">' + unit + "</span>" : "") + "</div>";
      var keyDrawn = picture(problem.key_figure || problem.figure, languages, problem.open ? undefined : answerOn(problem, languages),
        { given: problem.given, kept: (kept || {})[problem.id] });
      var keyChoices = choices(problem, languages, 1, true);
      var lookLine = problem.look_for ? inEach(languages, function (l) { return rich(problem.look_for[l][0]); }, "p", "", "look") : "";
      var ansText = problem.open ? lookLine :
        (shownOnPicture(problem) || problem.choices ? "" : inEach(languages, function (l) { return esc(wordsFor(pack, l).answer) + ": " + answerHtml(problem, l); }, "p", "", "answer")) + lookLine;
      var sideWide = sceneArt && (cfg.art_position === "left" || cfg.art_position === "right") ? wide * 0.52 : wide;
      return {
        id: problem.id,
        index: index,
        number: counted(index + 1),
        chapter: chapter,
        opensChapter: opens,
        open: !!problem.open,
        story: problem.story ? line(problem.story, "story") : "",
        text: inEach(languages, function (l) { return writer(problem).rich(problem.text[l]); }, "p", "", "say"),
        forAdult: problem.for_adult ? inEach(languages, function (l) {
          return "<b>" + esc(wordsFor(pack, l).forAdult) + ":</b> " + rich(problem.for_adult[l] || "");
        }, "p", "for-adult") : "",
        benchmarks: chapter ? chapter.benchmarks : [],
        cites: chapter ? chapter.cites : [],
        art: sceneArt,
        figure: drawn ? drawn.html : "",
        figureWidth: figureWidth(drawn),
        fitFigure: function (maxWide, maxScale) { return drawn ? fitted(drawn, maxWide || sideWide, maxScale || BOOK_MOST) : ""; },
        writeBox: write,
        choices: choices(problem, languages, BOOK_CHOICES),
        fitChoices: function (scale) { return choices(problem, languages, scale || BOOK_CHOICES); },
        answer: {
          figure: keyDrawn ? keyDrawn.html : "",
          choices: keyChoices,
          text: ansText,
          isShownOnPicture: shownOnPicture(problem)
        }
      };
    });
    var wordMap = {};
    ["belongsTo", "contents", "answers", "forAdult", "answer", "benchmarks"].forEach(function (k) { wordMap[k] = words(k); });
    var kit = {
      esc: esc,
      page: function (inner, extraClass, attrs) {
        var cls = "page" + (extraClass ? " " + String(extraClass).trim() : "");
        var extra = attrs && attrs.problemId ? ' data-problem="' + esc(attrs.problemId) + '"' : "";
        return '<section class="' + esc(cls) + '"' + extra + ">" + inner + "</section>";
      },
      cover: function () {
        return '<section class="page cover">' +
          '<div class="cover-titles">' + coverTitles + coverSub + "</div>" +
          '<div class="cover-art">' + coverArt + "</div>" +
          '<div class="belongs">' + words("belongsTo") + '<span class="line"></span></div>' +
          '<p class="cover-foot">' + both(languages, function (l) { return gradeName(l, pack.grade, wordsFor(pack, l)); }) + " · Teacher Kit · " +
          both(languages, function (l) { return themeWord(theme, pack, l, "theme"); }) + "</p></section>";
      },
      inside: function () {
        if (!pack.for_adult && !chapterModels.length) { return ""; }
        return '<section class="page inside">' +
          (pack.for_adult ? '<section class="focus">' + inEach(languages, function (l) {
            return '<span class="label">' + esc(wordsFor(pack, l).forAdult) + "</span><br>" + rich(pack.for_adult[l] || "");
          }) + "</section>" : "") +
          (chapterModels.length ? "<h2>" + words("contents") + '</h2><ol class="contents">' + chapterModels.map(function (chapter) {
            return '<li><span class="chapter-name">' + chapter.title + '</span><span class="leader"></span><span class="at">' + counted(chapter.startsOn) + "</span></li>";
          }).join("") + "</ol>" : "") +
          citeLines(pack, languages, ["standards"], "small").join("") +
          "</section>";
      },
      chapterPage: function (chapter) {
        if (!chapter) { return ""; }
        return '<section class="page chapter-opener" data-chapter="' + esc(chapter.id) + '">' +
          '<span class="chapter-badge">' + chapter.number + "</span>" +
          '<h2 class="chapter-opener-title">' + chapter.title + "</h2>" +
          (chapter.art ? '<div class="chapter-art">' + chapter.art + "</div>" : '<div class="chapter-rule"></div>') +
          (chapter.cites.length ? '<p class="codes">' + citeJoin(pack, chapter.cites, " · ") + "</p>" : "") +
          "</section>";
      },
      activity: function (item) {
        var pos = item.art ? " with-art art-" + cfg.art_position : "";
        var named = item.chapter ? item.chapter.title : "";
        var showChapterHeading = item.opensChapter && !cfg.chapter_pages;
        var fig = item.fitFigure();
        var work = (fig || item.writeBox ? '<div class="act">' + fig + item.writeBox + "</div>" : "") +
          item.choices + (item.open && !fig ? '<div class="draw"></div>' : "");
        return '<section class="page activity' + pos + '" data-problem="' + esc(item.id) + '">' +
          '<header class="page-head"><span class="chapter-name">' + (showChapterHeading ? "" : named) + '</span><span class="page-number">' + item.number + "</span></header>" +
          (showChapterHeading ? '<h2 class="chapter">' + named + "</h2>" : "") +
          item.story + item.text +
          '<div class="page-body">' +
            (item.art ? '<div class="page-art">' + item.art + "</div>" : "") +
            '<div class="page-work">' + work + "</div>" +
          "</div>" +
          '<footer class="page-foot">' + item.forAdult + (item.cites.length ? '<p class="codes">' + citeJoin(pack, item.cites, " · ") + "</p>" : "") + "</footer></section>";
      },
      answers: function (perPage) {
        var per = allowedAnswersPerPage(perPage) ? perPage : cfg.answers_per_page;
        var cols = per === 4 ? 2 : (per === 6 && !isLandscape ? 2 : 3);
        var rows = Math.ceil(per / cols);
        var cells = items.map(function (item) {
          return '<li><span class="num">' + item.number + '</span><div class="finished">' + item.answer.figure +
            item.answer.choices + "</div>" + item.answer.text + "</li>";
        });
        var sheets = [];
        for (var at = 0; at < cells.length; at += per) {
          sheets.push('<section class="page answers">' + (at ? "" : "<h2>" + words("answers") + "</h2>") +
            '<ol class="answer-grid" style="--ans-cols: ' + cols + "; --ans-rows: " + rows + '">' +
            cells.slice(at, at + per).join("") + "</ol></section>");
        }
        return sheets.join("");
      }
    };
    var bookClasses = ["book", "style-" + cfg.style, "frame-" + cfg.frame].concat(isLandscape ? ["landscape"] : []);
    if (options && typeof options.layout === "function") {
      var model = {
        title: coverTitles,
        subtitle: coverSub,
        forAdult: pack.for_adult ? inEach(languages, function (l) { return rich(pack.for_adult[l] || ""); }) : "",
        grade: both(languages, function (l) { return gradeName(l, pack.grade, wordsFor(pack, l)); }),
        theme: theme,
        paper: pack.paper || "",
        orientation: cfg.orientation,
        layout: cfg,
        languages: languages.slice(),
        benchmarks: citeGroups(pack).reduce(function (all, group) { return all.concat(citedIn(group, "standards").map(function (entry) { return entry.code; })); }, []),
        cites: citeGroups(pack),
        cover: { html: coverArt, image: coverImg, figure: coverSvg, subtitle: coverSub },
        chapters: chapterModels,
        items: items,
        words: wordMap
      };
      var custom = options.layout(model, kit), htmlOut = "", cssOut = "", extraCls = "";
      if (typeof custom === "string") { htmlOut = custom; }
      else if (custom && typeof custom === "object") {
        htmlOut = Array.isArray(custom.pages) ? custom.pages.filter(Boolean).join("") : typeof custom.html === "string" ? custom.html : "";
        if (custom.css) { cssOut = safeCss(String(custom.css)); }
        if (typeof custom.className === "string") {
          extraCls = custom.className.split(/\s+/).filter(function (c) { return /^[A-Za-z][A-Za-z0-9_-]{0,39}$/.test(c); }).join(" ");
        }
      }
      if (!htmlOut || !htmlOut.trim()) {
        throw new Error("layout.js must return an HTML string, { html }, or { pages }.");
      }
      if (extraCls) { bookClasses.push(extraCls); }
      return page(theme, languages, "worksheet", htmlOut, true, bookClasses.join(" "), cssOut);
    }
    var pages = [kit.cover()];
    var inside = kit.inside();
    if (inside) { pages.push(inside); }
    items.forEach(function (item) {
      if (cfg.chapter_pages && item.opensChapter && item.chapter) { pages.push(kit.chapterPage(item.chapter)); }
      pages.push(kit.activity(item));
    });
    pages.push(kit.answers(cfg.answers_per_page));
    return page(theme, languages, "worksheet", pages.join("\n"), true, bookClasses.join(" "));
  }

  // A drill sheet: the facts in columns, each with a line for its answer, the time they are done in, and a chart to
  // keep the score on and meet or beat the last one. A fact written the same in each language, as 7 × 9 is, is
  // written once.
  function drillSheet(pack, languages, theme) {
    var count = pack.problem.length;
    var who = '<section class="who">' +
      '<div class="field">' + both(languages, function (l) { return wordsFor(pack, l).name; }) + '<span class="line"></span></div>' +
      '<div class="field">' + both(languages, function (l) { return wordsFor(pack, l).date; }) + '<span class="line"></span></div>' +
      '<div class="score">' + both(languages, function (l) { return themeWord(theme, pack, l, "score"); }) + '<span class="box"></span>/ ' + counted(count) + "</div></section>";
    var time = pack.minutes ? '<p class="directions">' + both(languages, function (l) { return esc(wordsFor(pack, l).time.replace("{}", counted(pack.minutes, l))); }) + "</p>" : "";
    var longest = 0;
    var items = pack.problem.map(function (problem, index) {
      var write = writer(problem), said = languages.map(function (l) { longest = Math.max(longest, String(problem.text[l]).length); return write.rich(problem.text[l]); });
      var unit = problem.unit ? '<span class="unit">' + both(languages, function (l) { return unitOf(problem, l); }) + "</span>" : "";
      return '<li><span class="num">' + counted(index + 1) + '</span><span class="fact">' +
        (said.every(function (one) { return one === said[0]; }) ? said[0] : said.join(" / ")) + "</span>" +
        (onScreen(pack) ? typedBox(pack, problem) : '<span class="blank"></span>') + unit + "</li>";
    }).join("");
    var tries = "", boxes = "";
    for (var n = 1; n <= 8; n++) { tries += "<td>" + counted(n) + "</td>"; boxes += '<td class="box"></td>'; }
    var chart = '<section class="tries"><p class="label">' + both(languages, function (l) { return esc(wordsFor(pack, l).tries); }) +
      "</p><table><tr>" + tries + "</tr><tr>" + boxes + "</tr></table></section>";
    return page(theme, languages, "worksheet", masthead(pack, theme, languages, "worksheet") + who + time +
      '<ol class="drill" style="--across: ' + (longest <= 14 ? 4 : longest <= 28 ? 3 : 2) + '">' + items + "</ol>" + chart + footer(pack, theme, languages), false, orientClass(pack));
  }

  // Things to do with the hands, which an adult leads: one card each, for that adult. No program checks a card.
  function activityCards(pack, lang) {
    if (!(pack.activity || []).length) { return ""; }
    var languages = languagesOf(pack, lang), theme = themeOf(pack);
    pack = begin(pack, languages);
    function word(key) { return both(languages, function (l) { return wordsFor(pack, l)[key]; }); }
    function part(key, inner) { return '<div class="part"><h3>' + word(key) + "</h3>" + inner + "</div>"; }
    function line(table) { return inEach(languages, function (l) { return rich(table[l] || ""); }, "p"); }
    function list(table, tag) {
      return inEach(languages, function (l) { return (table[l] || []).map(function (x) { return "<li>" + rich(x) + "</li>"; }).join(""); }, tag);
    }
    var cards = pack.activity.map(function (activity) {
      var about = activity.minutes === undefined ? "" : '<p class="about">' +
        both(languages, function (l) { return wordsFor(pack, l).minutes.replace("{}", counted(activity.minutes, l)); }) + "</p>";
      return '<section class="card"><h2>' + languages.map(function (l) { return rich(activity.title[l] || ""); }).join(" / ") + "</h2>" + about +
        part("goal", line(activity.goal)) + part("need", list(activity.need, "ul")) + part("how", list(activity.how, "ol")) +
        (activity.ask ? part("ask", list(activity.ask, "ul")) : "") + (activity.watch ? part("watch", line(activity.watch)) : "") +
        (activity.easier ? part("easier", line(activity.easier)) : "") + (activity.harder ? part("harder", line(activity.harder)) : "") + "</section>";
    }).join("\n");
    return page(theme, languages, "activity", masthead(pack, theme, languages, "activity") + cards + footer(pack, theme, languages));
  }

  // Pages to print and use with the hands: cards to cut apart along dashed lines, or a board or a mat to use whole.
  // Each piece is a thing, a numeral, a word or any picture, drawn to fill its place. One page for each material.
  function materials(pack, lang) {
    if (!(pack.material || []).length) { return ""; }
    var languages = languagesOf(pack, lang), theme = themeOf(pack);
    pack = begin(pack, languages);
    return pack.material.map(function (material) {
      var cut = material.cut !== false, cells = "";
      for (var copy = 0; copy < (material.copies || 1); copy++) {
        cells += material.pieces.map(function (piece) { return '<div class="piece">' + Figures.piece(piece, rich, languages).html + "</div>"; }).join("");
      }
      return page(theme, languages, "materials", masthead(pack, theme, languages, "materials") +
        "<h2>" + languages.map(function (l) { return rich(material.title[l] || ""); }).join(" / ") + "</h2>" +
        (material.note ? inEach(languages, function (l) { return rich(material.note[l] || ""); }, "p", "piece-note") : "") +
        (cut ? '<p class="small">' + both(languages, function (l) { return wordsFor(pack, l).cutOut; }) + "</p>" : "") +
        '<div class="pieces ' + (cut ? "cut" : "whole") + '" style="--across: ' + (material.across || 3) + '">' + cells + "</div>" +
        footer(pack, theme, languages));
    }).join("\n");
  }

  // The tabs a page shows for a pack: only the things it has. A pack with no problems has no worksheet and no key,
  // and nothing for the Checks tab to report unless there is a lesson.
  function tabsOf(pack, hasLesson) {
    var asks = (pack.problem || []).length > 0 || !!pack.sheets;
    // A page for students is its lesson and its worksheet: no key, no checks, and nothing for the adult.
    if (pack.for === "students") { return (hasLesson ? ["lesson"] : []).concat(asks ? ["worksheet"] : []); }
    return (hasLesson ? ["lesson"] : []).concat((pack.activity || []).length ? ["activity"] : [],
      (pack.material || []).length ? ["materials"] : [], asks ? ["worksheet", "key"] : [], asks || hasLesson ? ["checks"] : []);
  }

  // kept: what each problem's check kept, by id, from the checks: a worked example and a solution shown on the
  // sheet print those values in their steps.
  function worksheet(pack, lang, kept, options) {
    var languages = languagesOf(pack, lang), theme = themeOf(pack);
    requireWords(pack, languages);
    pack = begin(pack, languages);   // the things this pack draws itself, and no other pack's, among the rest
    if (isBook(pack)) { return book(pack, languages, theme, kept, options); }
    if (isYoung(pack)) { return youngSheet(pack, languages, theme); }
    if (isDrill(pack)) { return drillSheet(pack, languages, theme); }
    var cfg = layoutOf(pack), onePerPage = cfg.one_per_page, workSpace = cfg.work_space;
    var count = pack.problem.length;
    var runTitle = languages.map(function (l) { return esc((pack.title || {})[l] || "Teacher Kit"); }).join(" / ");
    // fixed: the pack says how tall this one is, so it is never made shorter to fit a page.
    function workBox(spaceIn, fixed) {
      if (workSpace === "none") { return ""; }
      var cls = workSpace === "grid" ? "work" : "work work-" + workSpace;
      return '<div class="' + cls + '" style="--space: ' + spaceIn + 'in"' + (fixed ? " data-fixed" : "") + "></div>";
    }
    var who = '<section class="who">' +
      '<div class="field">' + both(languages, function (l) { return wordsFor(pack, l).name; }) + '<span class="line"></span></div>' +
      '<div class="field">' + both(languages, function (l) { return wordsFor(pack, l).date; }) + '<span class="line"></span></div>' +
      '<div class="score">' + both(languages, function (l) { return themeWord(theme, pack, l, "score"); }) + '<span class="box"></span>/ ' + counted(count) + "</div></section>";
    var directions = inEach(languages, function (l) {
      var own = ((pack.words || {})[l] || {}).directions;
      return esc(workSpace === "grid" || own ? wordsFor(pack, l).directions : (BLANK_DIRECTIONS[l] || wordsFor(pack, l).directions));
    }, "p", "directions");
    var itemList = pack.problem.map(function (problem, index) {
      var write = writer(problem), parts = partsOf(problem);
      var text = inEach(languages, function (l) { return write.rich(problem.text[l]); }, "p", "text");
      // On a page of its own a net is drawn as wide as the sheet, with room to write in each of its faces.
      var figure = onePerPage && problem.figure && problem.figure.net === "box" ? Object.assign({ roomy: true }, problem.figure) : problem.figure;
      var drawn = picture(figure, languages, undefined, { given: problem.given }, answersOf(problem)), asked;
      var bodyInner;
      if (parts) {
        // Each part has its own words, its own room to work in and its own place to answer. The room of the whole
        // problem is shared out among them.
        var each = Math.max(0.8, Math.round(SPACE[problem.level] * 1.6 / parts.length * 10) / 10);
        asked = '<ol class="parts">' + parts.map(function (part, at) {
          return '<li><span class="part">(' + part.letter + ')</span><div class="part-body">' +
            inEach(languages, function (l) { return write.rich(problem.part[at].text[l]); }, "p", "text") +
            workBox(part.open ? Math.max(each, 1.4) : each) + answerPlace(pack, part, languages) + "</div></li>";
        }).join("") + "</ol>";
        bodyInner = level(pack, theme, problem.level, languages) + text + shownSteps(problem, languages, false, kept) + workLine(pack, problem, languages) +
          (onePerPage ? underPicture(drawn, asked) : beside(drawn, asked));
      } else {
        // An open problem is answered in the space to work in: an explanation or a drawing does not fit on a line.
        // A proof is written in its table.
        var fixed = typeof problem.work_rows === "number" && problem.work_rows > 0, space = fixed ? problem.work_rows * 0.25 :
          (problem.open ? OPEN_SPACE : SPACE[problem.level]);
        var workspace = problem.proof ? underPicture(drawn, proofTable(pack, problem, languages, problem.proof_show || "none")) :
          onePerPage ? (drawn ? '<div class="prob-figure">' + drawn.html + "</div>" : "") + workBox(space, fixed) :
          beside(drawn, workBox(space, fixed));
        bodyInner = level(pack, theme, problem.level, languages) + text + shownSteps(problem, languages, false, kept) + workLine(pack, problem, languages) +
          workspace + answerPlace(pack, problem, languages);
      }
      if (onePerPage) {
        var run = '<header class="page-run"><span>' + runTitle + '</span><span class="page-of">' + counted(index + 1) + " / " + counted(count) + "</span></header>";
        return '<li class="problem">' + run + '<div class="prob-row"><span class="num">' + counted(index + 1) + '</span><div class="body">' +
          bodyInner + "</div></div>" + footer(pack, theme, languages) + "</li>";
      }
      return '<li class="problem"><span class="num">' + counted(index + 1) + '</span><div class="body">' + bodyInner + "</div></li>";
    });
    var intro = masthead(pack, theme, languages, "worksheet") + who + directions + workedExamples(pack, languages, kept);
    if (onePerPage) {
      return page(theme, languages, "worksheet",
        '<section class="ws-page ws-intro">' + intro + footer(pack, theme, languages) + "</section>\n" +
        '<ol class="problems">\n' + itemList.join("\n") + "\n</ol>", false, sheetClasses(pack));
    }
    var foot = footer(pack, theme, languages);
    return page(theme, languages, "worksheet", intro + '<ol class="problems"' + pageRoom(pack) + ">\n" +
      (itemList.length ? attachClosing(itemList, foot).join("\n") + "\n</ol>" : "</ol>" + foot), false, sheetClasses(pack), runningLine(pack, languages, "worksheet"));
  }

  // A proof in two columns, a statement and its reason on each line. show says what the worksheet prints for the
  // student to finish: "statements", "reasons", "none" for an empty row for each line, or "all" on the key. Math is
  // the same in every language; words given in each are printed in each.
  function proofTable(pack, problem, languages, show) {
    var write = writer(problem);
    function cell(value, shown) {
      if (!shown) { return ""; }
      if (!value || typeof value !== "object") { return write.rich(String(value)); }
      return languages.map(function (l) { return '<span lang="' + l + '"' + dirOf(l) + ">" + saying(l, function () { return write.rich(value[l]); }) + "</span>"; }).join(" / ");
    }
    return '<table class="proof"><thead><tr><th></th><th>' + both(languages, function (l) { return wordsFor(pack, l).statement; }) + "</th><th>" +
      both(languages, function (l) { return wordsFor(pack, l).reason; }) + "</th></tr></thead><tbody>" +
      problem.proof.map(function (line, n) {
        return '<tr><td class="step">' + counted(n + 1) + "</td><td>" + cell(line[0], show === "all" || show === "statements") + "</td><td>" +
          cell(line[1], show === "all" || show === "reasons") + "</td></tr>";
      }).join("") + "</tbody></table>";
  }
  // What the key prints for an open problem in place of an answer: what a strong response shows, and a plain
  // statement that no program checked it.
  // write: what writes the problem's own values into a line, which a part has from its problem.
  function lookFor(pack, problem, languages, write) {
    write = write || writer(problem);
    return '<p class="label">' + both(languages, function (l) { return wordsFor(pack, l).lookFor; }) + "</p>" +
      inEach(languages, function (l) {
        return problem.look_for[l].map(function (line) { return "<li>" + write.rich(line) + "</li>"; }).join("");
      }, "ul", "", "look-for") +
      // A problem that is solved and explained has a checked answer: what no program read is the explanation.
      // Where answers vary there is no one answer to tell from its explanation: the lines say what every right answer has.
      (problem.varies || problem.proof ? "" : inEach(languages, function (l) { return esc(problem.open ? wordsFor(pack, l).notChecked : wordsFor(pack, l).explanation); }, "p", "small"));
  }
  // What each known mistake leads to, from the checks, with the words for the mistake where the pack gives them.
  function trapLines(pack, problem, languages, found) {
    if (found === undefined || found === null) { return ""; }
    var traps = Core.trapsOf(problem);
    var marks = marksNow((pack.langs && pack.langs[0]) || "en");
    return (Array.isArray(found) ? found : [found]).map(function (gives, at) {
      var plain = typeof gives === "string" && marks ? Core.toPlain(gives, marks) : gives;
      var mistake = (traps[at] || {}).mistake;
      return inEach(languages, function (l) {
        return esc(wordsFor(pack, l).trap) + ": " + answerHtml(problem, l, plain) + (mistake && mistake[l] ? ' <span class="mistake">' + rich(mistake[l]) + "</span>" : "");
      }, "p", "trap");
    }).join("");
  }

  // One way to solve a problem, step by step. The key prints it under the hints, and its last step ends on the
  // checked answer. A step can print a value the check kept on the way, so it cannot state a different one.
  function solutionSteps(pack, problem, languages, kept) {
    var write = writer(problem, kept);
    return '<p class="label">' + both(languages, function (l) { return wordsFor(pack, l).solution; }) + "</p>" +
      inEach(languages, function (l) {
        return problem.solution[l].map(function (step) { return "<li>" + solvedStep(write(step), problem) + "</li>"; }).join("");
      }, "ol", "", "solution");
  }

  // traps: what the gap gives on each problem that has a trap, by id, from the checks. The key prints it for the teacher.
  // kept: what each problem's check kept for its hints and the steps of its solution, by id, from the checks too.
  function answerKey(pack, lang, traps, kept) {
    traps = traps || {};
    var languages = languagesOf(pack, lang), theme = themeOf(pack), young = isYoung(pack);
    requireWords(pack, languages);
    pack = begin(pack, languages);
    var parts = [masthead(pack, theme, languages, "key")];
    if (young && pack.for_adult) {
      parts.push('<section class="focus">' + inEach(languages, function (l) {
        return '<span class="label">' + esc(wordsFor(pack, l).forAdult) + "</span><br>" + rich(pack.for_adult[l] || "");
      }) + "</section>");
    }
    if (pack.focus) {
      parts.push('<section class="focus">' + inEach(languages, function (l) {
        return '<span class="label">' + esc(wordsFor(pack, l).gap) + "</span><br>" + rich(pack.focus[l] || "");
      }) + "</section>");
    }
    // An open problem has no answer to list, and neither has one whose answer is shown on its picture, so the list
    // skips them and keeps every problem's own number.
    // An answer in the list at the top: a problem whose answers vary shows one, as an example.
    // An answer in words is listed in each language the key is in, Friday / viernes, with its letter, where it has one, once.
    function glanced(item) {
      var lead = item.varies ? esc(wordsFor(pack, languages[0]).forExample) + " " : "";
      if (languages.length < 2) { return lead + answerHtml(item, languages[0]); }
      var said = languages.map(function (l) { return answerHtml(item, l); });
      if (said[0] === said[1]) { return lead + said[0]; }
      var letter = /^<b class="letter">[^<]*<\/b> /.exec(said[0]);
      return lead + (letter ? letter[0] : "") + said.map(function (one) { return letter && one.indexOf(letter[0]) === 0 ? one.slice(letter[0].length) : one; }).join(" / ");
    }
    var skipped = [];
    var glance = pack.problem.map(function (problem, index) {
      var lettered = partsOf(problem), said;
      if (lettered) {
        said = lettered.filter(function (part) { return !part.open; }).map(function (part) { return '<span class="part">(' + part.letter + ")</span> " + glanced(part); }).join(" ");
        said = said && "<span>" + said + "</span>";
      } else {
        said = problem.open || problem.proof || shownOnPicture(problem) ? "" : glanced(problem);
      }
      if (!said) { skipped.push(index + 1); return ""; }
      return '<li><span class="num">' + counted(index + 1) + "</span>" + said + "</li>";
    }).join("");
    if (glance) {   // none when every answer is marked on its picture
      var skipNote = skipped.length && languages.some(function (l) { return !!wordsFor(pack, l).seePage; }) ?
        inEach(languages, function (l) {
          var tmpl = wordsFor(pack, l).seePage;
          return tmpl ? esc(tmpl.replace("{}", skipped.map(function (n) { return counted(n, l); }).join(", "))) : "";
        }, "p", "small glance-skip") : "";
      parts.push('<section class="glance"><p class="label">' + both(languages, function (l) { return wordsFor(pack, l).glance; }) +
        "</p><ol>" + glance + "</ol>" + skipNote + "</section>");
    }
    var cfg = layoutOf(pack), onePerPage = cfg.one_per_page && !young && !isDrill(pack);
    var count = pack.problem.length;
    var runTitle = both(languages, function (l) { return wordsFor(pack, l).key; }) + " · " +
      languages.map(function (l) { return esc((pack.title || {})[l] || "Teacher Kit"); }).join(" / ");
    // A drill sheet's key is its answers at a glance.
    var itemList = (isDrill(pack) ? [] : pack.problem).map(function (problem, index) {
      var write = writer(problem, kept), lettered = partsOf(problem);
      var text = inEach(languages, function (l) { return write.rich(problem.text[l]); }, "p", "text");
      // What the key says of one answer: the answer, what each known mistake leads to, and what to look for in an
      // explanation. For an open problem, what to look for alone.
      function answered(item) {
        if (item.open) { return lookFor(pack, item, languages, write); }
        // A proof is its own answer: the key prints it whole, says a program read it, and what to look for.
        if (item.proof) {
          return proofTable(pack, item, languages, "all") + inEach(languages, function (l) { return esc(wordsFor(pack, l).proofChecked); }, "p", "small") +
            (item.look_for ? lookFor(pack, item, languages, write) : "");
        }
        var line = shownOnPicture(item) ? "" : inEach(languages, function (l) {
          return esc(item.varies ? wordsFor(pack, l).varies : wordsFor(pack, l).answer) + ": " + answerHtml(item, l);
        }, "p", "answer");
        var chosen = !young && Core.choicesOf(Core.inLanguage(item, languages[0])).length ? options(item, languages, true) : "";
        return chosen + line + trapLines(pack, item, languages, traps[item.id]) + (item.look_for ? lookFor(pack, item, languages, write) : "");
      }
      var answer = !lettered ? answered(problem) : '<ol class="parts">' + lettered.map(function (part, at) {
        return '<li><span class="part">(' + part.letter + ')</span><div class="part-body">' +
          inEach(languages, function (l) { return write.rich(problem.part[at].text[l]); }, "p", "text") + answered(part) + "</div></li>";
      }).join("") + "</ol>";
      // A young sheet's activity may come with no hints and no solution: its key shows the page finished instead.
      var hints = !problem.hints ? "" : inEach(languages, function (l) {
        return (problem.hints[l] || []).map(function (hint, i) { return "<span><b>" + esc(wordsFor(pack, l).hint) + " " + counted(i + 1, l) + "</b>" + write.rich(hint) + "</span>"; }).join("");
      }, "div", "", "hints");
      var notes = answer + hints + (problem.open || !problem.solution ? "" : solutionSteps(pack, problem, languages, kept));
      // The key draws the finished picture if the problem gives one (key_figure): how the work should look.
      var drawn = picture(problem.key_figure || problem.figure, languages, problem.open || problem.proof ? undefined : answerOn(problem, languages),
        { given: problem.given, kept: (kept || {})[problem.id] });
      if (young) {
        notes = choices(problem, languages, 1, true) + notes;
        return '<li class="problem"><span class="num">' + counted(index + 1) + '</span><div class="body">' + text +
          beside(drawn, drawn ? '<div class="notes">' + notes + "</div>" : notes) + "</div></li>";
      }
      var bodyInner = level(pack, theme, problem.level, languages) + text + shownSteps(problem, languages, true, kept) + workLine(pack, problem, languages) +
        (problem.proof ? underPicture(drawn, notes) : beside(drawn, drawn ? '<div class="notes">' + notes + "</div>" : notes));
      if (onePerPage) {
        var run = '<header class="page-run"><span>' + runTitle + '</span><span class="page-of">' + counted(index + 1) + " / " + counted(count) + "</span></header>";
        return '<li class="problem">' + run + '<div class="prob-row"><span class="num">' + counted(index + 1) + '</span><div class="body">' +
          bodyInner + "</div></div>" + footer(pack, theme, languages) + "</li>";
      }
      return '<li class="problem"><span class="num">' + counted(index + 1) + '</span><div class="body">' + bodyInner + "</div></li>";
    });
    var refs = citeLines(pack, languages, ["standards", "practices"], "small");
    // A standard from anywhere else is printed as the pack gives it. No list is here to check it against.
    if ((pack.standard || []).length) {
      refs.push('<div class="standards small"><p><b>' + both(languages, function (l) { return wordsFor(pack, l).standards; }) + "</b></p><ul>" +
        pack.standard.map(function (given) {
          return "<li>" + (given.code ? "<b>" + esc(given.code) + "</b> " : "") + esc(given.text) + " <i>" + esc(given.from) + "</i></li>";
        }).join("") + "</ul></div>");
    }
    var leafItems = [];
    (pack.problem || []).forEach(function (problem) {
      if (!problem) { return; }
      if (Array.isArray(problem.part) && problem.part.length) {
        problem.part.forEach(function (part) { if (part) { leafItems.push(part); } });
      } else {
        leafItems.push(problem);
      }
    });
    var hasOpen = leafItems.some(function (item) { return !!item.open; }) ||
      (pack.problem || []).some(function (problem) { return !!(problem && problem.open); });
    var hasChecked = leafItems.some(function (item) { return !item.open; });
    if (!hasOpen) {
      refs.push(inEach(languages, function (l) { return esc(wordsFor(pack, l).confirmed); }, "p", "small note"));
    } else if (hasChecked && languages.some(function (l) { return !!wordsFor(pack, l).confirmedMixed; })) {
      refs.push(inEach(languages, function (l) { return esc(wordsFor(pack, l).confirmedMixed || ""); }, "p", "small note"));
    }
    if (onePerPage) {
      var introHtml = '<section class="ws-page key-intro">' + parts.join("\n") + "\n" + refs.join("\n") + "\n" + footer(pack, theme, languages) + "</section>";
      return page(theme, languages, "key", introHtml + (itemList.length ? '\n<ol class="problems key">\n' + itemList.join("\n") + "\n</ol>" : ""), young, sheetClasses(pack));
    }
    var closing = refs.join("\n") + (refs.length ? "\n" : "") + footer(pack, theme, languages);
    if (itemList.length) {
      parts.push('<ol class="problems key">\n' + attachClosing(itemList, closing).join("\n") + "\n</ol>");
    } else {
      parts = parts.concat(refs);
      parts.push(footer(pack, theme, languages));
    }
    return page(theme, languages, "key", parts.join("\n"), young, orientClass(pack), young ? "" : runningLine(pack, languages, "key"));
  }

  // Styles for the sheets. Everything is scoped to .kit-sheet so it cannot touch the rest of the page.
  // paper: "letter" or "a4" where the pack names one. Otherwise a sheet prints on the printer's own paper, letter or
  // A4, and flows to fit it: its pictures shrink to the width there is.
  // layout: optional [layout] settings (orientation, style, frame, css_text).
  function sheetCss(theme, paper, layout, pack) {
    var answers = onScreen(pack);
    var vars = Themes.cssVariables(theme).replace(":root", ".kit-sheet");
    var cfg = layoutOf({ layout: layout }), isLandscape = cfg.orientation === "landscape";
    var pageSize = paper === "a4" ? ("A4" + (isLandscape ? " landscape" : "")) :
      paper === "letter" ? ("letter" + (isLandscape ? " landscape" : "")) :
      isLandscape ? "landscape" : "";
    var bookW = paper === "a4" ? (isLandscape ? "11.69in" : "8.27in") : (isLandscape ? "11in" : "8.5in");
    var bookH = paper === "a4" ? (isLandscape ? "8.27in" : "11.69in") : (isLandscape ? "8.5in" : "11in");
    var printH = paper === "a4" ? (isLandscape ? "7.37in" : "10.79in") : (isLandscape ? "7.6in" : "10.1in");
    var sheetWide = isLandscape ? (paper === "a4" ? "11.69in" : "11in") : "8.5in";
    var customCss = cfg.css_text ? safeCss(cfg.css_text) : "";
    return vars + "\n" + [
      "@page { " + (pageSize ? "size: " + pageSize + "; " : "") + "margin: .45in .5in; }",
      ".kit-sheet { -webkit-print-color-adjust: exact; print-color-adjust: exact; background: var(--desk); color: var(--ink);",
      "  font: 11.5pt/1.5 var(--body); padding: .3in 0; }",
      ".kit-sheet * { box-sizing: border-box; }",
      // In a language written from right to left, math and pictures still run from left to right.
      ".kit-sheet [dir=rtl] .tex, .kit-sheet[dir=rtl] .tex, .kit-sheet[dir=rtl] svg, .kit-sheet [dir=rtl] svg { direction: ltr; unicode-bidi: isolate; }",
      ".kit-sheet[dir=rtl] [lang]:not([dir]) { direction: ltr; }",
      ".kit-sheet h1, .kit-sheet h2, .kit-sheet p { margin: 0; }",
      ".kit-sheet .sheet { max-width: " + sheetWide + "; margin: 0 auto; background: #FFFFFF; padding: .55in .6in .45in; border-radius: 4px;",
      "  box-shadow: 0 1px 2px rgba(20,30,40,.08), 0 14px 36px rgba(20,30,40,.12); }",
      ".kit-sheet .masthead { display: flex; align-items: center; justify-content: space-between; gap: .25in; }",
      ".kit-sheet .titles { display: flex; flex-direction: column; gap: .05in; min-width: 0; }",
      ".kit-sheet .kicker { font: 600 8.5pt/1.2 var(--body); letter-spacing: .1em; text-transform: uppercase; color: var(--muted); }",
      ".kit-sheet h1 { font: var(--display-weight) 24pt/1.1 var(--display); letter-spacing: var(--display-tracking); color: var(--accent); text-wrap: balance; }",
      ".kit-sheet .title-2 { font: var(--display-weight) 14pt/1.2 var(--display); letter-spacing: var(--display-tracking); color: var(--accent2); }",
      ".kit-sheet .emblem { flex: none; width: 1.05in; }",
      ".kit-sheet .emblem svg { display: block; width: 100%; height: auto; }",
      ".kit-sheet .strip { height: .32in; margin: .16in 0 .2in; border-radius: 6px; overflow: hidden; }",
      ".kit-sheet .banner { margin: -.06in 0 .2in; border-radius: 10px; overflow: hidden; border: 1px solid var(--grid-strong); break-inside: avoid; }",
      ".kit-sheet .banner img { display: block; width: 100%; max-height: 1.75in; object-fit: cover; }",
      ".kit-sheet .who { display: grid; grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr) auto; gap: .28in; align-items: end; margin-bottom: .12in; }",
      ".kit-sheet .field { display: flex; align-items: flex-end; gap: .08in; font: 600 9.5pt/1.2 var(--body); color: var(--muted); }",
      ".kit-sheet .field .line { flex: 1; height: .28in; border-bottom: 1.5px solid var(--ink); }",
      ".kit-sheet .score { display: flex; align-items: center; gap: .08in; padding: .05in .12in; border: 1.5px solid var(--accent); border-radius: 8px;",
      "  font: var(--display-weight) 10pt/1 var(--display); letter-spacing: var(--display-tracking); color: var(--accent); white-space: nowrap; }",
      ".kit-sheet .score .box { width: .42in; height: .3in; background: #FFFFFF; border: 1.5px solid var(--accent); border-radius: 4px; }",
      ".kit-sheet .directions { font-size: 9.5pt; color: var(--muted); margin-bottom: .04in; }",
      ".kit-sheet ol.problems { list-style: none; margin: 0; padding: 0; }",
      ".kit-sheet li.problem { display: grid; grid-template-columns: .44in minmax(0, 1fr); gap: 0 .16in; padding: .17in 0;",
      "  border-top: 1px solid var(--grid-strong); break-inside: avoid; }",
      ".kit-sheet li.problem:first-child { border-top: 0; }",
      // On paper the rule between two problems is drawn in the gap between them, which a page break takes away: a
      // problem that starts a page has none over it. A browser that draws no rules in gaps keeps the line above each.
      "@supports (row-rule: 1px solid red) { @media print {",
      "  .kit-sheet:not(.one-per-page):not(.young) ol.problems { display: flex; flex-direction: column; row-gap: .34in; row-rule: 1px solid var(--grid-strong); }",
      "  .kit-sheet:not(.one-per-page):not(.young) ol.problems > li.problem { border-top: 0; padding-top: 0; padding-bottom: 0; }",
      "  .kit-sheet:not(.one-per-page):not(.young) ol.problems > li.problem:first-child { padding-top: .17in; } } }",
      "@media print {",
      // The first problem of a key starts under the title and runs on to the next page, rather than leave the title alone.
      "  .kit-sheet[data-kind=key]:not(.one-per-page):not(.young) ol.problems > li.problem:first-child { break-inside: auto; }",
      "  .kit-sheet[data-kind=key] :is(.level, .text, .todo, .label) { break-after: avoid; } .kit-sheet[data-kind=key] :is(svg.figure, svg.box-figure, table, .look-for li, .hints span, .ex-steps li) { break-inside: avoid; }",
      // Room to work in that web/app.js made shorter, so that a problem fits on the page before.
      "  .kit-sheet .work:not([data-fixed]) { height: var(--fit, var(--space)); } }",
      ".kit-sheet .num { width: .42in; height: .42in; display: grid; place-items: center; background: var(--accent); color: #FFFFFF;",
      "  border-radius: var(--badge-radius); font: var(--display-weight) 15pt/1 var(--display); }",
      ".kit-sheet .body { display: flex; flex-direction: column; gap: .09in; min-width: 0; }",
      // A drill sheet: its facts in columns, each with a line for the answer, and a row of boxes for the scores.
      ".kit-sheet ol.drill { list-style: none; margin: .12in 0 .24in; padding: 0; display: grid; grid-template-columns: repeat(var(--across), minmax(0, 1fr)); gap: .2in .32in; }",
      ".kit-sheet ol.drill li { display: flex; align-items: baseline; gap: .08in; font-size: 13pt; break-inside: avoid; }",
      ".kit-sheet ol.drill .num { width: auto; height: auto; min-width: .26in; display: inline; background: none; color: var(--muted); border-radius: 0; font: 600 8.5pt/1 var(--body); }",
      ".kit-sheet ol.drill .blank { flex: 1; min-width: .45in; height: 1.1em; border-bottom: 1.5px solid var(--ink); }",
      ".kit-sheet .tries table { border-collapse: collapse; margin-top: .06in; }",
      ".kit-sheet .tries td { width: .62in; border: 1.5px solid var(--grid-strong); text-align: center; font-size: 8.5pt; color: var(--muted); }",
      ".kit-sheet .tries td.box { height: .42in; }",
      ".kit-sheet .level { align-self: flex-start; display: inline-flex; align-items: center; gap: .07in; padding: .045in .11in; border-radius: 999px;",
      "  background: var(--tint); color: var(--accent); font: 600 8pt/1 var(--body); letter-spacing: .08em; text-transform: uppercase; }",
      ".kit-sheet .pips { display: inline-flex; gap: 2.5px; }",
      ".kit-sheet .pips i { width: 6px; height: 6px; border-radius: 50%; border: 1.3px solid var(--accent); }",
      ".kit-sheet .pips i.on { background: var(--accent); }",
      ".kit-sheet .cols { display: grid; grid-template-columns: repeat(var(--languages), minmax(0, 1fr)); gap: .04in .3in; }",
      '.kit-sheet.langs-2 .cols > :nth-child(2) { color: color-mix(in srgb, var(--accent2) 62%, var(--ink)); }',
      ".kit-sheet .example { background: var(--tint); border-radius: 10px; padding: .14in .18in; margin: .1in 0 .06in; break-inside: avoid; }",
      ".kit-sheet .example .cols > * { display: flex; flex-direction: column; gap: .05in; }",
      ".kit-sheet .ex-text { font-weight: 600; }",
      ".kit-sheet .ex-steps { margin: 0; padding-left: .25in; display: flex; flex-direction: column; gap: .03in; }",
      ".kit-sheet .ex-steps li::marker { color: var(--accent); font-weight: 600; }",
      ".kit-sheet .ex-answer { font-weight: 600; color: var(--accent); }",
      ".kit-sheet .ex-steps.shown { font-size: 10.5pt; }",
      ".kit-sheet .fill { display: inline-block; width: .6in; height: 1em; border-bottom: 1.5px solid var(--ink); margin: 0 .04in; vertical-align: baseline; }",
      ".kit-sheet .look-for { margin: 0; padding-left: .22in; display: flex; flex-direction: column; gap: .03in; font-size: 10.5pt; }",
      ".kit-sheet .look-for li::marker { color: var(--accent); }",
      ".kit-sheet .key .label { margin-bottom: 0; }",
      ".kit-sheet .beside { display: flex; align-items: flex-start; gap: .2in; }",
      ".kit-sheet .beside > .box-figure, .kit-sheet .beside > .figure { flex: none; max-width: 46%; }",
      ".kit-sheet .beside > :not(.box-figure):not(.figure) { flex: 1; min-width: 0; }",
      ".kit-sheet .stacked { display: flex; flex-direction: column; gap: .09in; min-width: 0; }",
      ".kit-sheet .notes { display: flex; flex-direction: column; gap: .09in; }",
      ".kit-sheet .box-figure { display: block; height: auto; }",
      ".kit-sheet .box-figure polygon, .kit-sheet .box-figure line { stroke: var(--ink); stroke-width: 1.6; stroke-linejoin: round; stroke-linecap: round; }",
      ".kit-sheet .box-figure .floor { fill: color-mix(in srgb, var(--muted) 14%, #FFFFFF); stroke: none; }",
      ".kit-sheet .box-figure .front { fill: color-mix(in srgb, var(--accent) 24%, #FFFFFF); }",
      ".kit-sheet .box-figure .top { fill: color-mix(in srgb, var(--accent) 11%, #FFFFFF); }",
      ".kit-sheet .box-figure .side { fill: color-mix(in srgb, var(--accent) 42%, #FFFFFF); }",
      ".kit-sheet .box-figure .unit { stroke-width: .9; }",
      ".kit-sheet .box-figure .hidden, .kit-sheet .box-figure .rise { stroke: var(--muted); stroke-width: 1.2; stroke-dasharray: 3 4; }",
      ".kit-sheet .box-figure .lid { fill: none; }",
      ".kit-sheet .box-figure .reach { fill: none; stroke: var(--ink); stroke-width: 1.2; }",
      ".kit-sheet .box-figure text { fill: var(--ink); font: 600 14px var(--body); text-anchor: middle; }",
      Figures.CSS.map(function (rule) { return rule.replace(/(^|, )(?=(table)?\.figure)/g, "$1.kit-sheet "); }).join("\n"),
      ".kit-sheet .cols.todo p { font-size: 10pt; color: var(--ink); }",
      ".kit-sheet .cols.todo b { color: var(--accent); font-weight: 600; }",
      ".kit-sheet .work { height: var(--space); border: 1.5px solid var(--grid-strong); border-radius: 8px; background-color: #FFFFFF;",
      "  background-image: linear-gradient(var(--grid) 1px, transparent 1px), linear-gradient(90deg, var(--grid) 1px, transparent 1px);",
      "  background-size: .25in .25in; background-position: -1px -1px; }",
      ".kit-sheet .work.work-blank { border: 0; border-radius: 0; background: transparent; }",
      ".kit-sheet .work.work-lined { border: 0; border-radius: 0; background-color: transparent;",
      "  background-image: repeating-linear-gradient(to bottom, transparent 0, transparent calc(.34in - 1px), var(--grid-strong) calc(.34in - 1px), var(--grid-strong) .34in);",
      "  background-size: 100% .34in; }",
      ".kit-sheet .answer-line { display: flex; justify-content: flex-end; align-items: flex-end; gap: .08in; font: 600 10pt/1.2 var(--body); }",
      ".kit-sheet .answer-line .blank { width: 1.6in; height: .3in; border-bottom: 1.5px solid var(--ink); }",
      ".kit-sheet .answer-line .unit { color: var(--muted); font-weight: 500; }",
      ".kit-sheet .parts { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: .1in; flex: 1; min-width: 0; }",
      ".kit-sheet .parts > li { display: grid; grid-template-columns: .3in minmax(0, 1fr); gap: 0 .05in; break-inside: avoid; }",
      ".kit-sheet .part { font: 600 10.5pt/1.45 var(--body); color: var(--accent); }",
      ".kit-sheet .part-body { display: flex; flex-direction: column; gap: .07in; min-width: 0; }",
      ".kit-sheet .options { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: .08in .32in; font-size: 11pt; }",
      ".kit-sheet .options li { display: flex; align-items: center; gap: .08in; }",
      ".kit-sheet .options .letter { flex: none; width: .26in; height: .26in; display: grid; place-items: center; border: 1.5px solid var(--ink); border-radius: 50%;",
      "  font: 600 9.5pt/1 var(--body); }",
      ".kit-sheet .options li.right .letter { background: var(--accent); border-color: var(--accent); color: #FFFFFF; }",
      ".kit-sheet .key .options { font-size: 10pt; color: var(--muted); }",
      ".kit-sheet .mistake { font-weight: 500; }",
      '.kit-sheet .mistake::before { content: "· "; }',
      ".kit-sheet .ex-body { display: flex; flex-direction: column; gap: .07in; flex: 1; min-width: 0; }",
      ".kit-sheet .methods { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .08in .3in; }",
      ".kit-sheet .method { display: flex; flex-direction: column; gap: .05in; border-top: 1.5px solid color-mix(in srgb, var(--accent) 35%, transparent); padding-top: .05in; }",
      ".kit-sheet .method-name { font: 600 10pt/1.2 var(--body); color: var(--accent); }",
      '.kit-sheet.langs-2 .method .ex-steps:nth-of-type(2) { color: color-mix(in srgb, var(--accent2) 62%, var(--ink)); }',
      ".kit-sheet .focus { background: var(--tint); border-radius: 10px; padding: .14in .18in; margin-bottom: .16in; }",
      ".kit-sheet .label { font: 600 8.5pt/1.2 var(--body); letter-spacing: .1em; text-transform: uppercase; color: var(--accent); margin-bottom: .06in; }",
      ".kit-sheet .glance { margin-bottom: .06in; }",
      ".kit-sheet .glance-skip { margin-top: .06in; }",
      ".kit-sheet .glance ol { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: .08in .12in; }",
      // A proof's two columns: a row tall enough to write a line in, by hand, where a cell is empty.
      ".kit-sheet table.proof { width: 100%; border-collapse: collapse; margin: .06in 0 .1in; font-size: 10.5pt; }",
      ".kit-sheet table.proof th, .kit-sheet table.proof td { border: 1px solid var(--grid-strong); padding: .04in .08in; text-align: start; vertical-align: middle; }",
      ".kit-sheet table.proof th { background: var(--tint); font: 600 9.5pt/1.2 var(--body); color: var(--muted); }",
      ".kit-sheet table.proof td { height: .34in; }",
      ".kit-sheet table.proof th:nth-child(2) { width: 52%; }",
      ".kit-sheet table.proof td.step, .kit-sheet table.proof th:first-child { width: .3in; text-align: center; color: var(--muted); }",
      ".kit-sheet .glance li { display: flex; align-items: center; gap: .07in; padding: .03in .13in .03in .03in; border: 1.5px solid var(--grid-strong);",
      "  border-radius: 999px; font-weight: 600; }",
      ".kit-sheet .glance .num { width: .3in; height: .3in; font-size: 10.5pt; }",
      ".kit-sheet .key li.problem .text { color: var(--muted); font-size: 10.5pt; }",
      ".kit-sheet .answer { font: 600 13pt/1.35 var(--body); color: var(--accent); }",
      ".kit-sheet .trap { font: 600 10pt/1.35 var(--body); color: var(--muted); }",
      ".kit-sheet .hints { display: flex; flex-direction: column; gap: .03in; font-size: 10pt; }",
      ".kit-sheet .hints b { color: var(--accent); font-weight: 600; margin-right: .05in; }",
      ".kit-sheet .solution { margin: 0; padding-left: .22in; display: flex; flex-direction: column; gap: .03in; font-size: 10pt; }",
      ".kit-sheet .solution li::marker { color: var(--accent); font-weight: 600; }",
      ".kit-sheet .solution .checked { color: var(--accent); font-weight: 600; }",
      ".kit-sheet .key .hints + .label, .kit-sheet .key .cols + .label { margin-top: .08in; }",
      ".kit-sheet .small { font-size: 9pt; color: var(--muted); }",
      ".kit-sheet .standards { margin-top: .08in; }",
      ".kit-sheet .standards p { margin: 0; }",
      ".kit-sheet .standards ul { margin: .03in 0 0; padding-left: .2in; }",
      ".kit-sheet .standards i::before { content: \"\\2014\\00a0\"; font-style: normal; }",
      ".kit-sheet .note { margin-top: .16in; }",
      ".kit-sheet .card h2, .kit-sheet[data-kind=materials] h2 { margin: .14in 0 .04in; font: var(--display-weight) 15pt/1.2 var(--display); color: var(--ink); }",
      ".kit-sheet .card + .card { margin-top: .2in; padding-top: .06in; border-top: 1px solid var(--grid-strong); }",
      ".kit-sheet .card .about { margin: 0; font-size: 10pt; color: var(--muted); }",
      ".kit-sheet .card .part { break-inside: avoid; }",
      ".kit-sheet .card h3 { margin: .12in 0 .03in; font: 600 9pt/1.2 var(--body); letter-spacing: .05em; text-transform: uppercase; color: var(--accent); }",
      ".kit-sheet .card p { margin: 0; }",
      ".kit-sheet .card ul, .kit-sheet .card ol { margin: 0; padding-left: .24in; display: flex; flex-direction: column; gap: .03in; }",
      ".kit-sheet .piece-note p { margin: 0 0 .04in; }",
      ".kit-sheet .pieces { display: grid; grid-template-columns: repeat(var(--across), minmax(0, 1fr)); grid-auto-rows: 1fr; margin-top: .12in; }",
      ".kit-sheet .pieces.cut { border-top: 1.5px dashed var(--muted); border-left: 1.5px dashed var(--muted); }",
      ".kit-sheet .pieces.cut .piece { border-right: 1.5px dashed var(--muted); border-bottom: 1.5px dashed var(--muted); }",
      ".kit-sheet .pieces.whole { gap: .3in; grid-auto-rows: auto; margin-top: .25in; }",
      ".kit-sheet .piece { display: flex; align-items: center; justify-content: center; padding: .12in; min-width: 0; break-inside: avoid; }",
      ".kit-sheet .piece svg { width: 100%; height: auto; max-height: 3.4in; }",
      ".kit-sheet .foot { display: flex; justify-content: space-between; gap: .2in; margin-top: .2in; padding-top: .08in;",
      "  border-top: 1px solid var(--grid-strong); font-size: 8pt; color: var(--muted); }",
      ".kit-sheet .sheet-close { grid-column: 1 / -1; break-inside: avoid; }",
      "@media print { .kit-sheet .foot { break-before: avoid; margin-top: .04in; padding-top: 0; } .kit-sheet .sheet-close { break-before: avoid; } }",
      ".kit-sheet a.cite-link { color: inherit; text-decoration: underline; text-decoration-color: color-mix(in srgb, var(--accent) 45%, transparent);",
      "  text-underline-offset: 2px; text-decoration-thickness: 1px; }",
      ".kit-sheet a.cite-link:hover { color: var(--accent); text-decoration-color: var(--accent); }",
      ".kit-sheet .tex svg { vertical-align: middle; max-width: 100%; }",
      ".kit-sheet .tex.done { white-space: nowrap; }",
      // The sheet for young children: large type and pictures, and room for a hand that is still learning to write.
      '.kit-sheet.young[data-kind="worksheet"] .who { grid-template-columns: minmax(0, 4.6in); margin-bottom: .1in; }',
      '.kit-sheet.young[data-kind="worksheet"] .field { font-size: 13pt; }',
      '.kit-sheet.young[data-kind="worksheet"] .field .line { height: .5in; }',
      '.kit-sheet.young[data-kind="worksheet"] li.problem { grid-template-columns: .56in minmax(0, 1fr); gap: 0 .2in; padding: .26in 0; }',
      '.kit-sheet.young[data-kind="worksheet"] .num { width: .54in; height: .54in; font-size: 20pt; }',
      '.kit-sheet.young[data-kind="worksheet"] .body { gap: .2in; }',
      ".kit-sheet.young .say { font: 600 20pt/1.3 var(--body); }",
      ".kit-sheet.young .act { display: flex; align-items: center; justify-content: space-evenly; gap: .35in; }",
      ".kit-sheet.young .act > svg { flex: 0 1 auto; min-width: 0; }",
      ".kit-sheet.young .write { flex: none; display: flex; align-items: flex-end; gap: .1in; font: 600 14pt/1.2 var(--body); }",
      ".kit-sheet.young .write .box { width: 1in; height: 1in; background: #FFFFFF; border: 2.5px solid var(--ink); border-radius: 12px; }",
      ".kit-sheet.young .choices { display: flex; justify-content: center; }",
      ".kit-sheet.young .draw { height: 3in; background: #FFFFFF; border: 2px dashed var(--grid-strong); border-radius: 14px; }",
      ".kit-sheet.young .for-adult { margin-top: .12in; padding-top: .1in; border-top: 1px solid var(--grid-strong); font-size: 9.5pt; color: var(--muted); }",
      ".kit-sheet.young .for-adult b { color: var(--ink); font-weight: 600; }",
      '.kit-sheet.young[data-kind="key"] .choices { justify-content: flex-start; }',
      // A book: every page a sheet of paper, the size of the page inside the margins when printed, and on screen a
      // sheet of its own. Its picture takes whatever room the page has left, and its lines are thick, to colour inside.
      ".kit-sheet.book .sheet { max-width: none; background: none; padding: 0; box-shadow: none; border-radius: 0;",
      "  display: flex; flex-direction: column; align-items: center; gap: .3in; }",
      ".kit-sheet.book .page { position: relative; width: " + bookW + "; max-width: 100%; height: " + bookH + ";",
      "  padding: .45in .5in; background: #FFFFFF; border-radius: 4px; display: flex; flex-direction: column; gap: .14in; overflow: hidden;",
      "  box-shadow: 0 1px 2px rgba(20,30,40,.08), 0 14px 36px rgba(20,30,40,.12); break-after: page; break-inside: avoid; }",
      ".kit-sheet.book .page:last-child { break-after: auto; }",
      ".kit-sheet.book .figure .thing path, .kit-sheet.book .figure .thing circle, .kit-sheet.book .figure .thing ellipse { stroke-width: 1.9; }",
      ".kit-sheet.book .figure .thing .s { stroke-width: 1.6; }",
      ".kit-sheet.book .figure .thing .thin { stroke-width: 1.1; }",
      ".kit-sheet.book .cover { justify-content: space-between; align-items: stretch; text-align: center; padding-top: .5in; }",
      ".kit-sheet.book .cover h1 { font-size: 44pt; line-height: 1.05; }",
      ".kit-sheet.book.landscape .cover h1 { font-size: 38pt; }",
      ".kit-sheet.book .cover .subtitle { font: 600 16pt/1.35 var(--body); color: var(--muted); margin-top: .1in; }",
      ".kit-sheet.book .cover-art { flex: 1 1 0; min-height: 0; display: flex; align-items: center; justify-content: center; padding: .1in 0; }",
      ".kit-sheet.book .cover-art > svg, .kit-sheet.book .act > svg { height: auto; max-height: 100%; max-width: 100%; min-width: 0; min-height: 0; }",
      ".kit-sheet.book .cover-art > img, .kit-sheet.book .page-art > img, .kit-sheet.book .chapter-art > img { display: block; max-width: 100%; max-height: 100%; width: auto; height: auto; object-fit: contain; }",
      ".kit-sheet.book .cover-art .emblem { width: 3.4in; }",
      ".kit-sheet.book .belongs { display: flex; align-items: flex-end; gap: .12in; font: 600 15pt/1.2 var(--body); text-align: start; }",
      ".kit-sheet.book .belongs .line { flex: 1; height: .5in; border-bottom: 2px solid var(--ink); }",
      ".kit-sheet.book .cover-foot { font-size: 9pt; color: var(--muted); }",
      ".kit-sheet.book .inside h2, .kit-sheet.book .answers h2 { font: var(--display-weight) 22pt/1.2 var(--display); color: var(--accent); margin: .12in 0 0; }",
      ".kit-sheet.book .contents { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: .15in; font-size: 13.5pt; }",
      ".kit-sheet.book.landscape .contents { gap: .08in; font-size: 12pt; column-count: 2; column-gap: .5in; }",
      ".kit-sheet.book .contents li { display: flex; align-items: baseline; gap: .1in; break-inside: avoid; }",
      ".kit-sheet.book .contents .leader { flex: 1; border-bottom: 1.5px dotted var(--grid-strong); }",
      ".kit-sheet.book .contents .at { font-weight: 600; }",
      ".kit-sheet.book .chapter-opener { align-items: center; justify-content: center; text-align: center; gap: .26in; }",
      ".kit-sheet.book .chapter-badge { width: .78in; height: .78in; display: grid; place-items: center; border-radius: 50%;",
      "  background: var(--tint); border: 2.5px solid var(--accent); color: var(--accent); font: var(--display-weight) 28pt/1 var(--display); }",
      ".kit-sheet.book .chapter-opener-title { font: var(--display-weight) 38pt/1.12 var(--display); letter-spacing: var(--display-tracking); color: var(--accent); max-width: 90%; text-wrap: balance; }",
      ".kit-sheet.book .chapter-rule { width: 2.2in; height: 4px; border-radius: 999px; background: var(--accent); opacity: .35; }",
      ".kit-sheet.book .chapter-art { flex: 0 1 4.2in; min-height: 0; display: flex; align-items: center; justify-content: center; max-width: 85%; }",
      ".kit-sheet.book .chapter-opener .codes { font-size: 9pt; color: var(--muted); }",
      ".kit-sheet.book .page-head { display: flex; justify-content: space-between; align-items: center; min-height: .3in;",
      "  font: 600 10.5pt/1.2 var(--body); color: var(--muted); }",
      ".kit-sheet.book .page-number { width: .44in; height: .44in; display: grid; place-items: center; border: 2px solid var(--accent);",
      "  border-radius: 50%; color: var(--accent); font: var(--display-weight) 14.5pt/1 var(--display); }",
      ".kit-sheet.book h2.chapter { font: var(--display-weight) 26pt/1.15 var(--display); letter-spacing: var(--display-tracking); color: var(--accent); margin-top: -.32in; }",
      ".kit-sheet.book .story { font: 500 14.5pt/1.4 var(--body); color: var(--ink); background: var(--tint); border-radius: 10px; padding: .1in .16in; }",
      ".kit-sheet.book .say { font: 600 22pt/1.25 var(--body); }",
      ".kit-sheet.book.landscape .say { font-size: 20pt; }",
      ".kit-sheet.book .page-body { flex: 1 1 0; min-height: 0; display: flex; flex-direction: column; gap: .16in; }",
      ".kit-sheet.book .art-bottom .page-body { flex-direction: column-reverse; }",
      ".kit-sheet.book .art-left .page-body { flex-direction: row; align-items: stretch; gap: .32in; }",
      ".kit-sheet.book .art-right .page-body { flex-direction: row-reverse; align-items: stretch; gap: .32in; }",
      ".kit-sheet.book .page-art { flex: 1.15 1 0; min-height: 0; min-width: 0; display: flex; align-items: center; justify-content: center; padding: .04in 0; }",
      ".kit-sheet.book .page-work { flex: 1 1 0; min-height: 0; min-width: 0; display: flex; flex-direction: column; justify-content: center; gap: .16in; }",
      ".kit-sheet.book .art-top .page-work, .kit-sheet.book .art-bottom .page-work { flex: 0 1 auto; }",
      ".kit-sheet.book .art-left .page-art, .kit-sheet.book .art-right .page-art { flex: 1 1 0; }",
      ".kit-sheet.book .art-left .page-work, .kit-sheet.book .art-right .page-work { flex: 1.08 1 0; }",
      ".kit-sheet.book .act { flex: 1 1 0; min-height: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: .26in; }",
      ".kit-sheet.book.landscape .page:not(.with-art) .act { flex-direction: row; gap: .42in; }",
      ".kit-sheet.book .art-top .act, .kit-sheet.book .art-bottom .act { flex: 0 1 auto; gap: .2in; padding-top: .08in; }",
      ".kit-sheet.book .art-top .act > svg, .kit-sheet.book .art-bottom .act > svg { max-height: 2.35in; width: auto; max-width: 100%; }",
      ".kit-sheet.book.landscape .act > svg { max-height: 4.3in; width: auto; max-width: 100%; }",
      ".kit-sheet.book.landscape .art-left .act > svg, .kit-sheet.book.landscape .art-right .act > svg { max-height: 3.1in; }",
      ".kit-sheet.book .write .box { width: 1.35in; height: 1.35in; border-width: 3px; }",
      ".kit-sheet.book.landscape .write .box { width: 1.15in; height: 1.15in; }",
      ".kit-sheet.book .choices { padding: .04in 0 .08in; }",
      ".kit-sheet.book .choices svg { max-height: 1.8in; width: auto; max-width: 100%; }",
      ".kit-sheet.book.landscape .choices svg { max-height: 1.35in; }",
      ".kit-sheet.book .draw { flex: 1 1 0; height: auto; min-height: 2in; }",
      ".kit-sheet.book .page-foot { margin-top: auto; display: flex; flex-direction: column; gap: .04in; padding-top: .08in; border-top: 1px solid var(--grid-strong); }",
      ".kit-sheet.book .page-foot .for-adult { margin: 0; padding: 0; border: 0; }",
      ".kit-sheet.book .page-foot .codes { font-size: 8pt; color: var(--muted); }",
      ".kit-sheet.book .answer-grid { list-style: none; margin: 0; padding: 0; flex: 1 1 0; min-height: 0; display: grid;",
      "  grid-template-columns: repeat(var(--ans-cols, 3), minmax(0, 1fr)); grid-template-rows: repeat(var(--ans-rows, 3), minmax(0, 1fr)); gap: .14in; }",
      ".kit-sheet.book .answer-grid li { position: relative; display: flex; flex-direction: column; gap: .05in; min-height: 0; padding: .08in;",
      "  border: 1.5px solid var(--grid-strong); border-radius: 10px; font-size: 9.5pt; }",
      ".kit-sheet.book .answer-grid .num { position: absolute; top: .06in; left: .06in; width: .3in; height: .3in; font-size: 10.5pt; }",
      ".kit-sheet.book .answer-grid .finished { flex: 1 1 0; min-height: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: .04in; }",
      ".kit-sheet.book .answer-grid .finished > svg { width: 100%; height: auto; max-height: 100%; min-height: 0; }",
      ".kit-sheet.book .answer-grid .choices svg { max-height: .5in; width: auto; }",
      ".kit-sheet.book .answer-grid .answer { font-size: 11pt; }",
      ".kit-sheet.book .answer-grid .look { color: var(--muted); }",
      // Built-in book design styles: storybook, playful, minimal (classic is the base above).
      ".kit-sheet.book.style-storybook .cover-titles { padding-bottom: .12in; border-bottom: 2px solid color-mix(in srgb, var(--accent) 26%, transparent); }",
      ".kit-sheet.book.style-storybook h2.chapter { text-align: center; margin-top: -.24in; padding-bottom: .06in; border-bottom: 1.5px solid color-mix(in srgb, var(--accent) 24%, transparent); }",
      ".kit-sheet.book.style-storybook .story { text-align: center; font-style: italic; border: 1px solid color-mix(in srgb, var(--accent) 18%, transparent); }",
      ".kit-sheet.book.style-storybook .say { text-align: center; }",
      ".kit-sheet.book.style-storybook .page-number { background: var(--tint); }",
      ".kit-sheet.book.style-playful .page-head { background: var(--tint); padding: .06in .12in; border-radius: 12px; color: var(--accent); }",
      ".kit-sheet.book.style-playful .page-number { background: var(--accent); color: #FFFFFF; border: 0; }",
      ".kit-sheet.book.style-playful h2.chapter { margin-top: .02in; }",
      ".kit-sheet.book.style-playful .page-body { border: 2px solid var(--grid-strong); border-radius: 16px; padding: .14in; }",
      ".kit-sheet.book.style-playful .write .box { border-radius: 16px; border-color: var(--accent); }",
      ".kit-sheet.book.style-minimal .story { background: transparent; padding: 0; border-radius: 0; color: var(--muted); }",
      ".kit-sheet.book.style-minimal .page-number { border: 1.5px solid var(--grid-strong); color: var(--muted); }",
      // Decorative page frames around the printable page area.
      ".kit-sheet.book:not(.frame-none) .page:not(.answers) { padding: .52in .56in; }",
      '.kit-sheet.book:not(.frame-none) .page:not(.answers)::after { content: ""; position: absolute; inset: .28in .32in; pointer-events: none; }',
      ".kit-sheet.book.frame-line .page:not(.answers)::after { border: 2px solid color-mix(in srgb, var(--accent) 55%, transparent); }",
      ".kit-sheet.book.frame-double .page:not(.answers)::after { border: 4px double color-mix(in srgb, var(--accent) 55%, transparent); border-radius: 8px; }",
      ".kit-sheet.book.frame-rounded .page:not(.answers)::after { border: 2.5px solid color-mix(in srgb, var(--accent) 50%, transparent); border-radius: 18px; }",
      ".kit-sheet.book.frame-dashed .page:not(.answers)::after { border: 2.5px dashed color-mix(in srgb, var(--accent) 50%, transparent); border-radius: 16px; }",
      "@media screen and (max-width: 720px) {",
      "  .kit-sheet.book .page { height: auto; min-height: 9in; padding: .3in .22in; }",
      "  .kit-sheet.book .art-left .page-body, .kit-sheet.book .art-right .page-body { flex-direction: column; }",
      "  .kit-sheet.book:not(.frame-none) .page:not(.answers)::after { inset: .12in; }",
      "}",
      "@media print {",
      "  .kit-sheet.book .sheet { display: block; }",
      "  .kit-sheet.book .page { width: auto; height: " + printH + "; padding: 0; border-radius: 0; box-shadow: none; }",
      "  .kit-sheet.book:not(.frame-none) .page:not(.answers) { padding: .2in .24in; }",
      "  .kit-sheet.book:not(.frame-none) .page:not(.answers)::after { inset: 0; }",
      "}",
      "@media screen and (max-width: 720px) {",
      "  .kit-sheet.young .act { flex-direction: column; align-items: flex-start; }",
      "  .kit-sheet.young .say { font-size: 16pt; }",
      "  .kit-sheet { padding: 0; }",
      "  .kit-sheet .sheet { padding: .3in .22in; border-radius: 0; box-shadow: none; }",
      "  .kit-sheet .cols, .kit-sheet .who { grid-template-columns: minmax(0, 1fr); }",
      "  .kit-sheet .beside { flex-direction: column; align-items: stretch; }",
      "  .kit-sheet .beside > .box-figure, .kit-sheet .beside > .figure { max-width: 100%; align-self: flex-start; }",
      "  .kit-sheet .emblem { width: .75in; }",
      "  .kit-sheet .banner img { max-height: 1.35in; }",
      "  .kit-sheet h1 { font-size: 19pt; }",
      "}",
    ].concat(answers ? answers.css : [], [
      // One-problem-per-page worksheet and answer key layout: each page is its own sheet, with generous room to work.
      ".kit-sheet.one-per-page .sheet { max-width: none; background: none; padding: 0; box-shadow: none; border-radius: 0;",
      "  display: flex; flex-direction: column; align-items: center; gap: .28in; }",
      ".kit-sheet.one-per-page ol.problems { width: 100%; display: flex; flex-direction: column; align-items: center; gap: .28in; }",
      ".kit-sheet.one-per-page .ws-page, .kit-sheet.one-per-page li.problem { width: " + bookW + "; max-width: 100%; min-height: " + bookH + ";",
      "  padding: .5in .55in .42in; background: #FFFFFF; border-radius: 4px; display: flex; flex-direction: column; gap: .12in; border-top: 0;",
      "  box-shadow: 0 1px 2px rgba(20,30,40,.08), 0 14px 36px rgba(20,30,40,.12); break-after: page; break-inside: avoid; }",
      ".kit-sheet.one-per-page ol.problems > li.problem:last-child { break-after: auto; }",
      ".kit-sheet.one-per-page .ws-intro { gap: .09in; }",
      ".kit-sheet.one-per-page .ws-intro .banner { margin: .04in 0 .04in; border: 0; border-radius: 8px; }",
      ".kit-sheet.one-per-page .ws-intro .banner img { max-height: 1.05in; }",
      ".kit-sheet.one-per-page .ws-intro .who { margin-bottom: 0; }",
      ".kit-sheet.one-per-page .ws-intro .score { border: 0; padding: 0; border-radius: 0; gap: .06in; font: 600 9.5pt/1.2 var(--body); color: var(--muted); }",
      ".kit-sheet.one-per-page .ws-intro .score .box { width: .44in; height: .24in; border: 0; border-bottom: 1.5px solid var(--ink); border-radius: 0; background: transparent; }",
      ".kit-sheet.one-per-page .ws-intro .example { margin: 0; padding: .1in .15in; border-radius: 0 6px 6px 0;",
      "  background: color-mix(in srgb, var(--tint) 65%, #FFFFFF); border-left: 3px solid var(--accent); font-size: 10pt; line-height: 1.38; }",
      ".kit-sheet.one-per-page .ws-intro .example .beside > .box-figure, .kit-sheet.one-per-page .ws-intro .example .beside > .figure { max-width: 38%; }",
      ".kit-sheet.one-per-page .ws-intro .example .ex-steps { gap: .02in; }",
      ".kit-sheet.one-per-page .ws-intro .example .label { margin-bottom: .03in; }",
      ".kit-sheet.one-per-page .ws-intro .example .tex svg { max-height: 2.15em; width: auto; }",
      ".kit-sheet.one-per-page .ws-page > .foot, .kit-sheet.one-per-page li.problem > .foot { margin-top: auto; padding-top: .06in; }",
      ".kit-sheet.one-per-page .page-run { display: flex; justify-content: space-between; align-items: baseline; gap: .2in; padding-bottom: .08in;",
      "  border-bottom: 1px solid var(--grid-strong); font: 600 8.5pt/1.2 var(--body); letter-spacing: .04em; color: var(--muted); }",
      ".kit-sheet.one-per-page .page-run .page-of { font-variant-numeric: tabular-nums; color: var(--accent); }",
      ".kit-sheet.one-per-page .prob-row { flex: 1 1 auto; display: grid; grid-template-columns: .44in minmax(0, 1fr); gap: 0 .18in; padding-top: .08in; }",
      ".kit-sheet.one-per-page .prob-row > .body { display: flex; flex-direction: column; gap: .14in; min-width: 0; }",
      ".kit-sheet.one-per-page .level { padding: 0; border-radius: 0; background: transparent; }",
      ".kit-sheet.one-per-page[data-kind=worksheet] li.problem .text { font-size: 12.5pt; line-height: 1.55; }",
      ".kit-sheet.one-per-page .prob-figure { display: flex; justify-content: center; align-items: center; padding: .16in 0 .08in; }",
      ".kit-sheet.one-per-page .prob-figure > svg { max-width: 100%; height: auto; max-height: 3.1in; }",
      ".kit-sheet.one-per-page .prob-row > .body > .work { flex: 1 1 auto; height: auto; min-height: 2.2in; }",
      ".kit-sheet.one-per-page .prob-row > .body > .answer-line { margin-top: auto; padding-top: .1in; font-size: 11pt; }",
      ".kit-sheet.one-per-page .prob-row > .body > .answer-line .blank { width: 2.1in; }",
      ".kit-sheet.one-per-page .key-intro .focus { border-radius: 0 6px 6px 0; border-left: 3px solid var(--accent); background: color-mix(in srgb, var(--tint) 65%, #FFFFFF); }",
      ".kit-sheet.one-per-page .key-intro .glance li { border: 0; background: color-mix(in srgb, var(--tint) 70%, #FFFFFF); padding: .04in .13in .04in .04in; border-radius: 6px; }",
      "@media screen and (max-width: 720px) {",
      "  .kit-sheet.one-per-page .ws-page, .kit-sheet.one-per-page li.problem { min-height: auto; padding: .3in .22in; border-radius: 0; box-shadow: none; }",
      "}",
      "@media print {",
      "  .kit-sheet { background: #FFFFFF; padding: 0; }",
      "  .kit-sheet .sheet { margin: 0; padding: 0; max-width: none; border-radius: 0; box-shadow: none; }",
      "  .kit-sheet.one-per-page .sheet, .kit-sheet.one-per-page ol.problems { display: block; gap: 0; }",
      "  .kit-sheet.one-per-page .ws-page, .kit-sheet.one-per-page li.problem { width: auto; min-height: calc(" + printH + " - .06in); padding: 0; border-radius: 0; box-shadow: none; }",
      "  .kit-sheet[data-kind=key] .note { break-inside: avoid; }",
      "  .kit-sheet[data-kind=key]:not(.one-per-page) .note { margin-top: .02in; }",
      "  .kit-sheet[data-kind=key]:not(.one-per-page) .foot { margin-top: 0; }",
      "  .kit-sheet[data-kind=key]:not(.one-per-page) ol.problems > li.problem:last-child { padding-bottom: .1in; }",
      "}",
      theme.css,
      customCss
    ]).filter(Boolean).join("\n");
  }

  // High school as one band, written HS or as Florida's codes write it (MA.912), is called high school, not "grade 912".
  // Kindergarten is MA.K, called kindergarten, not "grade K".
  // words: the language's words (wordsFor); without them, the kit's own for en and es.
  function gradeName(lang, grade, words) {
    words = words || WORDS[lang] || WORDS.en;
    if (isKindergarten(grade)) { return words.kindergarten; }
    if (isPreK(grade)) { return words.preK; }
    return /^\s*(HS|912)\s*$/i.test(String(grade)) ? words.highSchool : words.grade.replace("{}", NOW.numbers ? counted(grade, lang) : grade);
  }

  // What a key needs of the checks, from their results: traps, what each known mistake leads to, by the id of its
  // problem or its part, and kept, what each check kept for the steps of a solution. One known mistake gives one
  // answer, and several, each in a table of its own, give a list in the order the pack has them. The parts of a
  // problem share its hints and its solution, so what they kept goes under the problem's own id. An answer given in
  // each language was checked in each, and what its check kept in one goes under the id, "@" and the language.
  function fromChecks(results) {
    var traps = {}, kept = {};
    (results || []).forEach(function (r) {
      if (r.traps !== undefined) { traps[r.id] = r.traps; } else if (r.trap !== undefined) { traps[r.id] = r.trap; }
      var id = r.of || r.id;
      if (r.kept) { kept[id] = kept[id] || {}; Object.keys(r.kept).forEach(function (name) { kept[id][name] = r.kept[name]; }); }
      Object.keys(r.keptIn || {}).forEach(function (language) { kept[r.id + "@" + language] = r.keptIn[language]; });
    });
    return { traps: traps, kept: kept };
  }

  // A lesson plan's quick check as its page prints it: its words with its given numbers written in, in each of the
  // plan's languages, beside its picture; and the styles the picture needs, scoped to it.
  function planQuick(problem, languages) {
    var write = writer(problem, {});
    var words = inEach(languages, function (l) { return write.rich([].concat(problem.text[l]).join("\n")); }, "p", "text");
    var drawn = picture(problem.figure, languages, undefined, { given: problem.given }, answersOf(problem));
    var css = Themes.cssVariables(Themes.resolve()).replace(":root", ".kit-quick") + "\n" +
      Figures.CSS.map(function (rule) { return rule.replace(/(^|, )(?=(table)?\.figure)/g, "$1.kit-quick "); }).join("\n");
    return { html: '<div class="kit-quick">' + (drawn ? beside(drawn, words) : words) + "</div>", css: css };
  }

  // A lesson plan's visual teaching figure (net, box of cubes, strip, graph, etc.), drawn with figures.js.
  function planVisual(figure, languages) {
    var drawn = picture(figure, languages, undefined, {}, []);
    var css = Themes.cssVariables(Themes.resolve()).replace(":root", ".plan-visual-fig") + "\n" +
      Figures.CSS.map(function (rule) { return rule.replace(/(^|, )(?=(table)?\.figure)/g, "$1.plan-visual-fig "); }).join("\n");
    return { html: drawn && drawn.html ? drawn.html : "", css: css };
  }

  return { worksheet: worksheet, answerKey: answerKey, planQuick: planQuick, planVisual: planVisual, sheetCss: sheetCss, themeOf: themeOf, gradeName: gradeName, answerValue: answerValue, fromChecks: fromChecks,
    WORDS: WORDS, cited: cited, answerOnScreen: answerOnScreen, onScreen: onScreen, activityCards: activityCards, materials: materials, tabsOf: tabsOf, esc: esc, rich: rich, languages: languages, languagesOf: languagesOf, wordsFor: wordsFor, languageName: languageName, themeWord: themeWord };
});

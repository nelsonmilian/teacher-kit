// The worksheet and the answer key, built as HTML from a pack, drawn in its theme.
// Math is left as LaTeX in <span class="tex" data-tex="..."> for the page to typeset; the plain text inside
// each span is what shows if typesetting is not possible. Runs in the page and under Node (for tests).
(function (root, factory) {
  var api = factory(root.KitCore || (typeof require === "function" ? require("./core.js") : null),
                    root.KitThemes || (typeof require === "function" ? require("./themes.js") : null),
                    root.KitFigures || (typeof require === "function" ? require("./figures.js") : null));
  if (typeof module === "object" && module.exports) { module.exports = api; }
  root.KitPages = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function (Core, Themes, Figures) {
  "use strict";

  var SPACE = { practice: 1.5, stretch: 1.9, challenge: 2.5 };  // inches of grid to work in, by level
  var OPEN_SPACE = 3;   // and for an open problem, whatever its level: its answer is a drawing and sentences

  var WORDS = {
    en: {
      worksheet: "Worksheet", key: "Answer key", name: "Name", date: "Date", answer: "Answer", hint: "Hint",
      gap: "What this set works on", grade: "Grade {} content", highSchool: "High school content", kindergarten: "Kindergarten content",
      benchmarks: "Florida B.E.S.T. benchmarks", standards: "Standards",
      solution: "One way to solve it", glance: "Answers at a glance", example: "Here's how", showWork: "Show your work:",
      directions: "Show your work in the grid under each problem.",
      language: "English", practice: "Practice", stretch: "Stretch", challenge: "Challenge", score: "Score", theme: "Classic", trap: "The gap gives",
      lookFor: "What to look for", notChecked: "No program can check this one. Read the student's thinking.",
      forAdult: "For the adult", preK: "Pre-K content",
      activity: "Activity card", goal: "What it practises", need: "You need", how: "What to do", ask: "Ask",
      watch: "Watch and listen for", easier: "To make it easier", harder: "To make it harder", minutes: "About {} minutes",
      materials: "To print", cutOut: "Cut along the dashed lines.",
      confirmed: "Every answer on this key was worked out by a program and matched when this page opened. " +
        "The wording of the problems and the steps of each solution were not checked by a program. Read each one before you hand it out."
    },
    es: {
      worksheet: "Hoja de trabajo", key: "Clave de respuestas", name: "Nombre", date: "Fecha", answer: "Respuesta",
      hint: "Pista", gap: "Lo que se practica en este conjunto", grade: "Contenido de grado {}",
      highSchool: "Contenido de bachillerato (high school)", kindergarten: "Contenido de kínder", language: "Español",
      practice: "Práctica", stretch: "Un paso más",
      challenge: "Reto", score: "Puntos", theme: "Clásico", trap: "El error da",
      benchmarks: "Puntos de referencia B.E.S.T. de Florida", standards: "Estándares", solution: "Una manera de resolverlo",
      glance: "Respuestas de un vistazo", example: "Así se hace", showWork: "Muestra tu trabajo:", directions: "Muestra tu trabajo en la cuadrícula debajo de cada problema.",
      lookFor: "Qué buscar", notChecked: "Ningún programa puede revisar esta respuesta. Lea el razonamiento del estudiante.",
      forAdult: "Para el adulto", preK: "Contenido de prekínder",
      activity: "Tarjeta de actividad", goal: "Lo que se practica", need: "Necesita", how: "Qué hacer", ask: "Pregunte",
      watch: "Observe y escuche", easier: "Para hacerlo más fácil", harder: "Para hacerlo más difícil", minutes: "Unos {} minutos",
      materials: "Para imprimir", cutOut: "Recorte por las líneas punteadas.",
      confirmed: "Un programa calculó y comprobó cada respuesta de esta clave al abrir esta página. " +
        "Ningún programa revisó la redacción de los problemas ni los pasos de cada solución. Lea cada uno antes de entregarlo."
    }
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
  function rich(text, blanks, asWritten) {
    return Core.segments(text, asWritten).map(function (part) {
      if ("tex" in part) { return texSpan(part.tex, plainOf(part.tex)); }
      return blanks ? esc(part.text).replace(/_{3,}/g, '<span class="fill"></span>') : esc(part.text);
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
  // The headings of an activity card, and the words on a page to print: only a pack with one needs them.
  var FOR_ACTIVITY = ["activity", "goal", "need", "how", "ask", "watch", "easier", "harder", "minutes"], FOR_MATERIAL = ["materials", "cutOut"];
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
  function isYoung(pack) { return pack.sheet === "young"; }
  // Every word a sheet prints in one language: the kit's own for en and es, the pack's [words.xx] for the rest.
  // Only a sheet with an open problem needs the words for one, only a kindergarten sheet the word for kindergarten,
  // only a pre-K sheet the word for pre-K, only a young sheet with a line for the adult the words that head it,
  // and only a pack that cites a standard from outside Florida's benchmarks the word that heads those.
  function wordsFor(pack, l) {
    var own = (pack.words || {})[l] || {}, out = {};
    var open = (pack.problem || []).some(function (problem) { return problem.open; });
    Object.keys(WORDS.en).forEach(function (key) {
      var word = own[key] !== undefined ? own[key] : (WORDS[l] || {})[key];
      if (typeof word !== "string" || !word) {
        if (FOR_OPEN.indexOf(key) >= 0 && !open) { return; }
        if (key === "kindergarten" && !isKindergarten(pack.grade)) { return; }
        if (key === "preK" && !isPreK(pack.grade)) { return; }
        if (key === "forAdult" && !(isYoung(pack) && pack.for_adult)) { return; }
        if (key === "standards" && !(pack.standard || []).length) { return; }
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
  function inEach(languages, pick, tag, css, cellCss) {
    tag = tag || "p";
    var cells = languages.map(function (l) {
      return "<" + tag + ' lang="' + l + '"' + (cellCss ? ' class="' + cellCss + '"' : "") + ">" + pick(l) + "</" + tag + ">";
    }).join("");
    return '<div class="cols' + (css ? " " + css : "") + '">' + cells + "</div>";
  }
  function both(languages, pick) { return languages.map(function (l) { return esc(pick(l)); }).join(" / "); }

  function themeOf(pack) { return Themes.resolve(pack.theme); }

  // A value as the key prints it, in words and as math: the stated answer, or, given text, another worked-out
  // value such as a trap's.
  function printed(problem, text) {
    // The form is what show_as says, or else the form the pack states the answer in: 0.75 stays a decimal and 40% a
    // percent. An answer that is text is printed as it is written, so a date such as 6/12 is not read as one half.
    // A trap's value may not fit the problem's form (9/4 is not an integer); then it is shown plainly.
    var form = Core.formOf(problem), raw = text === undefined ? problem.answer : text;
    var value = form === "text" ? String(raw).trim() : Core.parseAnswer(raw);
    // An answer with a letter, a root or π in it is stated as math, in LaTeX: it is typeset as it stands, with any
    // marks typed plainly in it (>=, 1/2, ×) made LaTeX first.
    // So is another value the checks worked out as math, such as what a gap gives, whatever form the answer has.
    var worked = text !== undefined && typeof value === "string" && /\\[A-Za-z{}]/.test(value);
    if ((form === "math" || worked) && typeof value === "string") { return { shown: mathPlain(value), source: Core.tex(value, "math"), math: true }; }
    try { Core.show(value, form); } catch (error) { form = undefined; }
    var shown = Core.show(value, form), source = Core.tex(value, form);
    // Only real math is typeset. A plain number or word stays text, so it matches the type around it.
    return { shown: shown, source: source, math: /\\(frac|times|div|sqrt|cdot|overline)|[\^_]/.test(source) };
  }
  function answerHtml(problem, language, text) {
    var value = printed(problem, text), unit = (problem.unit || {})[language] || "";
    return (value.math ? texSpan(value.source, value.shown) : esc(value.shown)) + (unit ? " " + esc(unit) : "");
  }
  // What writes a problem's own values into its text: its given numbers at {given.name}, and, where the checks
  // have run, what its check kept at {kept.name}. kept: what each problem's check kept, by the problem's id.
  function writer(problem, kept, id) {
    var values = { given: problem.given, kept: (kept || {})[id === undefined ? problem.id : id] };
    function write(text) { return Core.fill(text, values); }
    // The same, made safe and with its math marked for typesetting.
    write.rich = function (text, blanks) { return rich(write(text), blanks, datesIn(problem)); };
    return write;
  }
  // A problem whose answer is text written like a fraction, as the date 6/12 is. In its words a/b is such text
  // too, 6/1 and 6/12, and is printed as written: stacked, a date would read as six over twelve.
  function datesIn(problem) { return Core.formOf(problem) === "text" && /^\d+\/\d+$/.test(String(problem.answer).trim()); }
  // One step of a solution. {} is where the answer goes: the key prints the checked answer there, marked, in the
  // form it prints it everywhere else.
  function solvedStep(step, problem) {
    var value = printed(problem), inMath = texSpan(value.source, value.shown, "checked");
    var inText = value.math ? inMath : '<span class="checked">' + esc(value.shown) + "</span>";
    return Core.segments(step, datesIn(problem)).map(function (part) {
      if (!("tex" in part)) { return part.text.split("{}").map(esc).join(inText); }
      // In math the answer is written as math, in place: \sqrt{} is the root of the answer. Math that ends "= {}",
      // the usual last line, has its answer cut off as its own piece so that it can be marked like one in the
      // words. The empty group left behind keeps the space after the equals sign.
      function inPlace(tex) {
        return tex.replace(/(\\[\s\S])|\{\}/g, function (all, escaped) { return escaped || "{" + value.source + "}"; });
      }
      var last = /^([\s\S]*=)\s*\{\}$/.exec(part.tex);
      if (!last) { return texSpan(inPlace(part.tex), plainOf(inPlace(part.tex))); }
      return texSpan(inPlace(last[1]) + " {}", plainOf(inPlace(last[1]))) + inMath;
    }).join("");
  }

  function level(pack, theme, name, languages) {
    var filled = Core.LEVELS.indexOf(name) + 1, pips = "";
    for (var i = 0; i < 3; i++) { pips += '<i class="' + (i < filled ? "on" : "") + '"></i>'; }
    return '<span class="level"><span class="pips">' + pips + "</span>" + both(languages, function (l) { return themeWord(theme, pack, l, name); }) + "</span>";
  }

  function masthead(pack, theme, languages, kind) {
    var kicker = both(languages, function (l) { return wordsFor(pack, l)[kind]; });
    if (pack.grade !== undefined) { kicker += " · " + both(languages, function (l) { return gradeName(l, pack.grade, wordsFor(pack, l)); }); }
    var titles = languages.map(function (l) { return (pack.title || {})[l] || "Teacher Kit"; });
    var second = titles.length > 1 ? '<p class="title-2" lang="' + languages[1] + '">' + rich(titles[1]) + "</p>" : "";
    var banner = theme.banner && (kind === "worksheet" || kind === "activity") &&
      /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(theme.banner) ?
      '\n<div class="banner"><img src="' + theme.banner + '" alt=""></div>' : "";
    return '<header class="masthead"><div class="titles"><p class="kicker">' + kicker + "</p>" +
      '<h1 lang="' + languages[0] + '">' + rich(titles[0]) + "</h1>" + second + "</div>" +
      '<div class="emblem">' + theme.emblem + "</div></header>\n" + theme.strip + banner;
  }

  // What a pack works to, in short: its Florida codes, then each standard from anywhere else by its code, or by
  // whose it is when it has none.
  function cited(pack) {
    return (pack.benchmarks || []).concat((pack.standard || []).map(function (given) { return given.code || given.from; }));
  }
  function footer(pack, theme, languages) {
    return '<footer class="foot"><span>' + esc(cited(pack).join(" · ")) + "</span><span>Teacher Kit · " +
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

  function requireWords(pack, languages) {
    if (isYoung(pack)) { return requireYoung(pack, languages); }
    languages.forEach(function (l) { wordsFor(pack, l); });
    // A sheet for trying a problem before being shown how has no worked example: its pack says example = false.
    var example = pack.example;
    if (example !== false && (!example || !example.text || !example.steps)) {
      throw new Error("The pack needs a worked example: [example] with text and steps, so the worksheet shows what is wanted.");
    }
    languages.forEach(function (l) {
      if (example === false) { return; }
      if (!example.text[l]) { throw new Error("The worked example has no text in " + l + "."); }
      var steps = example.steps[l] || [];
      if (steps.length < 2 || steps.length > 5) { throw new Error("The worked example needs two to five steps in " + l + "."); }
    });
    (pack.problem || []).forEach(function (problem) {
      languages.forEach(function (l) {
        if (!(problem.work || {})[l]) { throw new Error("Problem " + problem.id + " needs a work line in " + l + ": what work to show."); }
        if (!(problem.text || {})[l]) { throw new Error("Problem " + problem.id + " has no text in " + l + "."); }
        if (((problem.hints || {})[l] || []).length !== 3) { throw new Error("Problem " + problem.id + " needs three hints in " + l + "."); }
        if (!problem.open && !(Array.isArray((problem.solution || {})[l]) && problem.solution[l].length)) {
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
  // A height of "?" is drawn open at the top, so nobody can measure the answer off the page.
  var UNIT = 24, DEEP = [0.5, 0.35], OPEN = 2.6;   // drawing units to a unit length; one unit back; how high "?" rises
  function boxFigure(figure) {
    if (!figure) { return ""; }
    var length = figure.box[0], width = figure.box[1], open = figure.box[2] === "?";
    var height = open ? OPEN : figure.box[2];
    var cubes = figure.fill === "full" ? height : figure.fill === "layer" ? 1 : 0;
    var side = 34, over = 12, under = 30;           // room for the labels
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
    // In front: the edges you can see. A box of unknown height has its uprights dashed and no top.
    var upright = open ? "rise" : "edge";
    parts.push(line("edge", [0, 0, 0], [L, 0, 0]), line("edge", [L, 0, 0], [L, 0, W]),
      line(upright, [0, 0, 0], [0, H, 0]), line(upright, [L, 0, 0], [L, H, 0]), line(upright, [L, 0, W], [L, H, W]));
    if (!open) { parts.push(face("lid", [[0, H, 0], [L, H, 0], [L, H, W], [0, H, W]])); }
    parts.push(label(L, at(L / 2, 0, 0), 0, 19), label(figure.box[2], at(0, H / 2, 0), -16, 5), label(W, at(L, 0, W / 2), 15, 14));

    var boxWide = wide + 2 * side, boxTall = tall + over + under;
    return '<svg class="box-figure" viewBox="0 0 ' + round(boxWide) + " " + round(boxTall) + '" width="' + round(boxWide / UNIT * 0.27) +
      'in" role="img" aria-label="' + esc(figure.box.join(" \u00d7 ")) + '">' + parts.join("") + "</svg>";
  }

  // The picture a problem asks for, as { html, wide }: a box, or one of the kinds web/figures.js draws. null for none.
  // answer: on the key, the checked answer, which goes wherever the picture's labels have {}.
  // values: the problem's given numbers and, on the key, what its check kept, written wherever a label of the picture
  // has {given.name} or {kept.name}.
  function picture(figure, languages, answer, values) {
    if (!figure) { return null; }
    figure = Core.fillFigure(figure, values);
    return figure.box ? { html: boxFigure(figure), wide: false } : Figures.draw(figure, rich, languages, answer);
  }
  // A checked answer in words, as the key prints it: 1 2/5 for 7/5 shown as a mixed number.
  function answerText(problem) { return printed(problem).shown; }

  // A drawing goes beside what the reader works with, so it adds little to the length of the printed sheet.
  // One too wide for that, such as a number line, goes above it, across the sheet.
  function beside(drawn, content, pictureAfter) {
    if (!drawn) { return content; }
    if (drawn.wide) { return '<div class="stacked">' + drawn.html + content + "</div>"; }
    return '<div class="beside">' + (pictureAfter ? content + drawn.html : drawn.html + content) + "</div>";
  }

  // A solution a problem shows on the sheet, for the student to study, finish or correct.
  // finished: on the key, where the problem's key_steps, if it has them, show the blanks filled in or the mistake put right.
  function shownSteps(problem, languages, finished, kept) {
    var steps = finished && problem.key_steps || problem.steps, write = writer(problem, kept);
    if (!steps) { return ""; }
    return inEach(languages, function (l) {
      return steps[l].map(function (step) { return "<li>" + write.rich(step, true) + "</li>"; }).join("");
    }, "ol", "", "ex-steps shown");
  }

  // The worked example: a problem like the ones below, solved step by step, with its checked answer.
  function workedExample(pack, languages, kept) {
    var ex = pack.example;
    if (ex === false) { return ""; }
    var write = writer(ex, kept, "example");
    var body = inEach(languages, function (l) {
      var steps = ex.steps[l].map(function (step) { return "<li>" + write.rich(step) + "</li>"; }).join("");
      return '<span class="ex-text">' + write.rich(ex.text[l]) + '</span><ol class="ex-steps">' + steps + "</ol>" +
        '<span class="ex-answer">' + esc(wordsFor(pack, l).answer) + ": " + answerHtml(ex, l) + "</span>";
    }, "div");
    return '<section class="example"><p class="label">' + both(languages, function (l) { return wordsFor(pack, l).example; }) + "</p>" + beside(picture(ex.figure, languages, undefined, { given: ex.given }), body, true) + "</section>";
  }

  function page(theme, languages, kind, body, young) {
    return '<article class="kit-sheet ' + (young ? "young " : "") + "theme-" + theme.name + " langs-" + languages.length + '" data-kind="' + kind +
      '" style="--languages: ' + languages.length + '"><div class="sheet">' + body + "</div></article>";
  }

  // A drawing at another size: a young child's picture is drawn large, and the sheet never lets it run past its edge.
  function zoomed(drawn, zoom) {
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
  function youngSheet(pack, languages, theme) {
    var who = '<section class="who"><div class="field">' + both(languages, function (l) { return wordsFor(pack, l).name; }) + '<span class="line"></span></div></section>';
    var items = pack.problem.map(function (problem, index) {
      var say = inEach(languages, function (l) { return writer(problem).rich(problem.text[l]); }, "p", "", "say");
      var drawn = picture(problem.figure, languages, undefined, { given: problem.given }), unit = problem.unit ? both(languages, function (l) { return problem.unit[l] || ""; }) : "";
      var write = problem.open || problem.choices || answeredOn(problem) ? "" :
        '<div class="write"><span class="box"></span>' + (unit ? '<span class="unit">' + unit + "</span>" : "") + "</div>";
      var act = drawn || write ? '<div class="act">' + (drawn ? zoomed(drawn, LARGE) : "") + write + "</div>" : "";
      return '<li class="problem"><span class="num">' + (index + 1) + '</span><div class="body">' + say + act +
        choices(problem, languages, CHOICES) + (problem.open && !drawn ? '<div class="draw"></div>' : "") + "</div></li>";
    }).join("\n");
    var adult = pack.for_adult ? inEach(languages, function (l) {
      return "<b>" + esc(wordsFor(pack, l).forAdult) + ":</b> " + rich(pack.for_adult[l] || "");
    }, "p", "for-adult") : "";
    return page(theme, languages, "worksheet", masthead(pack, theme, languages, "worksheet") + who +
      '<ol class="problems">\n' + items + "\n</ol>" + adult + footer(pack, theme, languages), true);
  }

  // Things to do with the hands, which an adult leads: one card each, for that adult. No program checks a card.
  function activityCards(pack, lang) {
    if (!(pack.activity || []).length) { return ""; }
    var languages = languagesOf(pack, lang), theme = themeOf(pack);
    function word(key) { return both(languages, function (l) { return wordsFor(pack, l)[key]; }); }
    function part(key, inner) { return '<div class="part"><h3>' + word(key) + "</h3>" + inner + "</div>"; }
    function line(table) { return inEach(languages, function (l) { return rich(table[l] || ""); }, "p"); }
    function list(table, tag) {
      return inEach(languages, function (l) { return (table[l] || []).map(function (x) { return "<li>" + rich(x) + "</li>"; }).join(""); }, tag);
    }
    var cards = pack.activity.map(function (activity) {
      var about = activity.minutes === undefined ? "" : '<p class="about">' +
        both(languages, function (l) { return wordsFor(pack, l).minutes.replace("{}", activity.minutes); }) + "</p>";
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
    Figures.own(pack.things);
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
    var asks = (pack.problem || []).length > 0;
    return (hasLesson ? ["lesson"] : []).concat((pack.activity || []).length ? ["activity"] : [],
      (pack.material || []).length ? ["materials"] : [], asks ? ["worksheet", "key"] : [], asks || hasLesson ? ["checks"] : []);
  }

  // kept: what each problem's check kept, by id, from the checks: a worked example and a solution shown on the
  // sheet print those values in their steps.
  function worksheet(pack, lang, kept) {
    var languages = languagesOf(pack, lang), theme = themeOf(pack);
    requireWords(pack, languages);
    Figures.own(pack.things);   // the things this pack draws itself, and no other pack's
    if (isYoung(pack)) { return youngSheet(pack, languages, theme); }
    var count = pack.problem.length;
    var who = '<section class="who">' +
      '<div class="field">' + both(languages, function (l) { return wordsFor(pack, l).name; }) + '<span class="line"></span></div>' +
      '<div class="field">' + both(languages, function (l) { return wordsFor(pack, l).date; }) + '<span class="line"></span></div>' +
      '<div class="score">' + both(languages, function (l) { return themeWord(theme, pack, l, "score"); }) + '<span class="box"></span>/ ' + count + "</div></section>";
    var directions = inEach(languages, function (l) { return esc(wordsFor(pack, l).directions); }, "p", "directions");
    var items = pack.problem.map(function (problem, index) {
      var text = inEach(languages, function (l) { return writer(problem).rich(problem.text[l]); }, "p", "text");
      var unit = problem.unit ? both(languages, function (l) { return problem.unit[l] || ""; }) : "";
      // An open problem is answered in the space to work in: an explanation or a drawing does not fit on a line.
      var answer = problem.open || marksPicture(problem) ? "" : '<div class="answer-line">' + both(languages, function (l) { return wordsFor(pack, l).answer; }) +
        '<span class="blank"></span>' + (unit ? '<span class="unit">' + unit + "</span>" : "") + "</div>";
      return '<li class="problem"><span class="num">' + (index + 1) + '</span><div class="body">' +
        level(pack, theme, problem.level, languages) + text + shownSteps(problem, languages, false, kept) + workLine(pack, problem, languages) +
        beside(picture(problem.figure, languages, undefined, { given: problem.given }), '<div class="work" style="--space: ' + (problem.open ? OPEN_SPACE : SPACE[problem.level]) + 'in"></div>') + answer + "</div></li>";
    }).join("\n");
    return page(theme, languages, "worksheet", masthead(pack, theme, languages, "worksheet") + who + directions + workedExample(pack, languages, kept) +
      '<ol class="problems">\n' + items + "\n</ol>" + footer(pack, theme, languages));
  }

  // What the key prints for an open problem in place of an answer: what a strong response shows, and a plain
  // statement that no program checked it.
  function lookFor(pack, problem, languages) {
    var write = writer(problem);
    return '<p class="label">' + both(languages, function (l) { return wordsFor(pack, l).lookFor; }) + "</p>" +
      inEach(languages, function (l) {
        return problem.look_for[l].map(function (line) { return "<li>" + write.rich(line) + "</li>"; }).join("");
      }, "ul", "", "look-for") +
      inEach(languages, function (l) { return esc(wordsFor(pack, l).notChecked); }, "p", "small");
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
    Figures.own(pack.things);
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
    var glance = pack.problem.map(function (problem, index) {
      return problem.open || shownOnPicture(problem) ? "" : '<li><span class="num">' + (index + 1) + "</span>" + answerHtml(problem, languages[0]) + "</li>";
    }).join("");
    if (glance) {   // none when every answer is marked on its picture
      parts.push('<section class="glance"><p class="label">' + both(languages, function (l) { return wordsFor(pack, l).glance; }) +
        "</p><ol>" + glance + "</ol></section>");
    }
    var items = pack.problem.map(function (problem, index) {
      var write = writer(problem, kept);
      var text = inEach(languages, function (l) { return write.rich(problem.text[l]); }, "p", "text");
      var answer = problem.open ? lookFor(pack, problem, languages) : shownOnPicture(problem) ? "" :
        inEach(languages, function (l) { return esc(wordsFor(pack, l).answer) + ": " + answerHtml(problem, l); }, "p", "answer");
      var trap = traps[problem.id] === undefined ? "" : inEach(languages, function (l) {
        return esc(wordsFor(pack, l).trap) + ": " + answerHtml(problem, l, traps[problem.id]);
      }, "p", "trap");
      // A young sheet's activity may come with no hints and no solution: its key shows the page finished instead.
      var hints = !problem.hints ? "" : inEach(languages, function (l) {
        return (problem.hints[l] || []).map(function (hint, i) { return "<span><b>" + esc(wordsFor(pack, l).hint) + " " + (i + 1) + "</b>" + write.rich(hint) + "</span>"; }).join("");
      }, "div", "", "hints");
      var notes = answer + trap + hints + (problem.open || !problem.solution ? "" : solutionSteps(pack, problem, languages, kept));
      // The key draws the finished picture if the problem gives one (key_figure): how the work should look.
      var drawn = picture(problem.key_figure || problem.figure, languages, problem.open ? undefined : answerText(problem),
        { given: problem.given, kept: (kept || {})[problem.id] });
      if (young) {
        notes = choices(problem, languages, 1, true) + notes;
        return '<li class="problem"><span class="num">' + (index + 1) + '</span><div class="body">' + text +
          beside(drawn, drawn ? '<div class="notes">' + notes + "</div>" : notes) + "</div></li>";
      }
      return '<li class="problem"><span class="num">' + (index + 1) + '</span><div class="body">' +
        level(pack, theme, problem.level, languages) + text + shownSteps(problem, languages, true, kept) + workLine(pack, problem, languages) +
        beside(drawn, drawn ? '<div class="notes">' + notes + "</div>" : notes) + "</div></li>";
    }).join("\n");
    parts.push('<ol class="problems key">\n' + items + "\n</ol>");
    if ((pack.benchmarks || []).length) {
      parts.push('<p class="small">' + both(languages, function (l) { return wordsFor(pack, l).benchmarks; }) + ": " + esc(pack.benchmarks.join(", ")) + "</p>");
    }
    // A standard from anywhere else is printed as the pack gives it. No list is here to check it against.
    if ((pack.standard || []).length) {
      parts.push('<div class="standards small"><p><b>' + both(languages, function (l) { return wordsFor(pack, l).standards; }) + "</b></p><ul>" +
        pack.standard.map(function (given) {
          return "<li>" + (given.code ? "<b>" + esc(given.code) + "</b> " : "") + esc(given.text) + " <i>" + esc(given.from) + "</i></li>";
        }).join("") + "</ul></div>");
    }
    parts.push(inEach(languages, function (l) { return esc(wordsFor(pack, l).confirmed); }, "p", "small note"));
    parts.push(footer(pack, theme, languages));
    return page(theme, languages, "key", parts.join("\n"), young);
  }

  // Styles for the sheets. Everything is scoped to .kit-sheet so it cannot touch the rest of the page.
  function sheetCss(theme) {
    var vars = Themes.cssVariables(theme).replace(":root", ".kit-sheet");
    return vars + "\n" + [
      "@page { size: letter; margin: .45in .5in; }",
      ".kit-sheet { -webkit-print-color-adjust: exact; print-color-adjust: exact; background: var(--desk); color: var(--ink);",
      "  font: 11.5pt/1.5 var(--body); padding: .3in 0; }",
      ".kit-sheet * { box-sizing: border-box; }",
      ".kit-sheet h1, .kit-sheet h2, .kit-sheet p { margin: 0; }",
      ".kit-sheet .sheet { max-width: 8.5in; margin: 0 auto; background: #FFFFFF; padding: .55in .6in .45in; border-radius: 4px;",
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
      ".kit-sheet .num { width: .42in; height: .42in; display: grid; place-items: center; background: var(--accent); color: #FFFFFF;",
      "  border-radius: var(--badge-radius); font: var(--display-weight) 15pt/1 var(--display); }",
      ".kit-sheet .body { display: flex; flex-direction: column; gap: .09in; min-width: 0; }",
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
      ".kit-sheet .box-figure text { fill: var(--ink); font: 600 14px var(--body); text-anchor: middle; }",
      Figures.CSS.map(function (rule) { return rule.replace(/(^|, )(?=(table)?\.figure)/g, "$1.kit-sheet "); }).join("\n"),
      ".kit-sheet .cols.todo p { font-size: 10pt; color: var(--ink); }",
      ".kit-sheet .cols.todo b { color: var(--accent); font-weight: 600; }",
      ".kit-sheet .work { height: var(--space); border: 1.5px solid var(--grid-strong); border-radius: 8px; background-color: #FFFFFF;",
      "  background-image: linear-gradient(var(--grid) 1px, transparent 1px), linear-gradient(90deg, var(--grid) 1px, transparent 1px);",
      "  background-size: .25in .25in; background-position: -1px -1px; }",
      ".kit-sheet .answer-line { display: flex; justify-content: flex-end; align-items: flex-end; gap: .08in; font: 600 10pt/1.2 var(--body); }",
      ".kit-sheet .answer-line .blank { width: 1.6in; height: .3in; border-bottom: 1.5px solid var(--ink); }",
      ".kit-sheet .answer-line .unit { color: var(--muted); font-weight: 500; }",
      ".kit-sheet .focus { background: var(--tint); border-radius: 10px; padding: .14in .18in; margin-bottom: .16in; }",
      ".kit-sheet .label { font: 600 8.5pt/1.2 var(--body); letter-spacing: .1em; text-transform: uppercase; color: var(--accent); margin-bottom: .06in; }",
      ".kit-sheet .glance { margin-bottom: .06in; }",
      ".kit-sheet .glance ol { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: .08in .12in; }",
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
      "@media print {",
      "  .kit-sheet { background: #FFFFFF; padding: 0; }",
      "  .kit-sheet .sheet { margin: 0; padding: 0; max-width: none; border-radius: 0; box-shadow: none; }",
      "}",
      theme.css
    ].join("\n");
  }

  // Typeset every math span inside a container. `render` is KitTypeset's MathJax (LaTeX in, an SVG out).
  function typeset(container, render, color) {
    var spans = Array.prototype.slice.call(container.querySelectorAll(".tex:not(.done)"));
    return Promise.all(spans.map(function (span) {
      var source = span.getAttribute("data-tex");
      // \displaystyle keeps fractions in a sentence full size, so a child can read them on paper.
      return render("{\\displaystyle " + source + "}", { displayMode: false, color: color || "currentColor" }).then(function (result) {
        var svg = result.svgElement;
        if (!svg.getAttribute("width") && result.width) { svg.setAttribute("width", result.width + "ex"); }
        if (!svg.getAttribute("height") && result.height) { svg.setAttribute("height", result.height + "ex"); }
        svg.setAttribute("role", "img");
        svg.setAttribute("aria-label", span.textContent);
        span.textContent = "";
        span.appendChild(svg);
        span.classList.add("done");
      }).catch(function () { span.classList.add("plain"); });
    }));
  }

  // Florida codes high school benchmarks MA.912: one band for grades 9 to 12, called high school, not "grade 912".
  // Kindergarten is MA.K, called kindergarten, not "grade K".
  // words: the language's words (wordsFor); without them, the kit's own for en and es.
  function gradeName(lang, grade, words) {
    words = words || WORDS[lang] || WORDS.en;
    if (isKindergarten(grade)) { return words.kindergarten; }
    if (isPreK(grade)) { return words.preK; }
    return Number(grade) === 912 ? words.highSchool : words.grade.replace("{}", grade);
  }

  return { worksheet: worksheet, answerKey: answerKey, sheetCss: sheetCss, typeset: typeset, themeOf: themeOf, gradeName: gradeName,
    WORDS: WORDS, cited: cited, activityCards: activityCards, materials: materials, tabsOf: tabsOf, esc: esc, rich: rich, languages: languages, languagesOf: languagesOf, wordsFor: wordsFor, languageName: languageName, themeWord: themeWord };
});

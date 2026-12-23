// What a pack's page shows, drawn when the page is built: its header, its guide, each of its tabs in each language
// the page shows, and the report of its checks. The page itself (web/app.js) puts these in place and carries none of
// the engine that drew them: only a page with a box to answer on screen carries the engine, to read what is typed. A
// lesson or a story it plays had its math worked out and its texts read when the page was built. A page to answer on
// screen is drawn with web/onscreen_draw.js too, which the build loads for it alone.
//
//   KitView.page(pack, results, { lesson: true, layout: fn })   the page, from the pack and the results of its checks
//   KitView.plan(data, results)                                 a lesson plan's quick check, pictures and answer
//
// Runs under Node, in src/check_answers.mjs --page and --plan-page, after core.js, themes.js, figures.js and pages.js.
(function (root, factory) {
  var api = factory(root.KitThemes || (typeof require === "function" ? require("./themes.js") : null),
                    root.KitPages || (typeof require === "function" ? require("./pages.js") : null),
                    root.KitCore || (typeof require === "function" ? require("./core.js") : null));
  if (typeof module === "object" && module.exports) { module.exports = api; }
  root.KitView = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function (Themes, Pages, Core) {
  "use strict";

  // The page's own words, in English or Spanish; the sheets are in the pack's languages.
  var UI = {
    en: { lesson: "Lesson", activity: "Activity card", materials: "To print", worksheet: "Worksheet", key: "Answer key", checks: "Checks", play: "Play", pause: "Pause",
      activityStep: "Read the card. It is for the adult who leads the activity: what to gather, what to do and what to watch for.",
      materialsStep: "Print these pages. Cut the pieces apart where the lines are dashed.",
      activityNote: "For the adult who leads the activity. A program read the math in it, but not what it asks the children to do: read it through before you use it.",
      materialsNote: "Print these pages, on card if you have it. Each page starts on a new sheet of paper.",
      back: "Back", next: "Next", restart: "Restart", step: "Step", of: "of",
      allOk: "Every answer was worked out by code and matched.",
      allOkMixed: "Every checked answer was worked out by code and matched. Open tasks have no answer to check.",
      allOkOpen: "All tasks on this page are open: no answer was checked by code.",
      notOk: "Some answers were not confirmed. The worksheet and key are hidden until they are fixed.",
      print: "To print, use your browser's Print command. If you are viewing it in chat, open the file in a browser tab first.",
      forGap: "Materials for this gap:", steps: ["Present the lesson to the class or the student.",
        "Print the worksheet. Students show their work in the grid under each problem.", "Mark it with the answer key."],
      sheetNote: "Print one for each student. They show their work in the grid under each problem and write the answer on the line.",
      youngSteps: ["Present the lesson to the class or the child.",
        "Print the worksheet. Read each direction aloud. The child answers on the page.", "Check it against the answer key, which shows the page finished."],
      youngSheetNote: "Print one for each child. Read each direction aloud. The child answers on the page: circling, drawing a line, drawing, or writing one number in the box.",
      book: "Book", bookSteps: ["Present the lesson to the class or the child.",
        "Print the book. On each page, read the line of the story and then the direction aloud. The child answers on the page.",
        "Check each page against the answers at the back of the book, which show each page finished."],
      bookNote: "Print the whole book, or the pages you need. On each page, read the line of the story and the direction aloud. The child answers on the page: coloring, circling, drawing a line, drawing, or writing one number in the box.",
      drillSteps: ["Present the lesson to the class or the student.",
        "Print the drill sheet. Students write each answer on its line in the time given.", "Mark it with the answer key. Each student writes the score in the chart, to meet or beat it next time."],
      drillSheetNote: "Print one for each student. They write each answer on its line in the time given, then the score in the chart at the foot.",
      studentSteps: ["Watch the lesson.", "Work each problem, and show your work on paper. Your teacher has the answers.", ""],
      studentNote: "Show your work on paper, or print this page and work on it.",
      keyNote: "For the teacher. Every answer here was worked out by code and matched when this page was built.",
      keyNoteMixed: "For the teacher. Checked answers on this key were worked out by code when this page was built. Open tasks were not checked by code: read the student's thinking.",
      keyNoteOpen: "For the teacher. No answer on this key was checked by code. Read the student's thinking.",
      allLook: "Every answer matched its check, but something in this pack was checked by nothing. Look again at:",
      lookKey: "Look again before you use this key. Each answer matched its check, but a number that went into the check or onto a picture was checked by nothing, or a line of the words does not add up. The Checks tab says which. Look again at:",
      lookExample: "the worked example", lookProblem: "problem", lookActivity: "activity card", lookMaterial: "page to print", lookPack: "the title or focus of the pack",
      noMath: "The math on this page could not be drawn: the page draws it with a typesetter it loads from the internet, and could not reach it. Until it can, math shows as code, such as \\frac{1}{2}. Connect to the internet and open the page again before you print." },
    es: { lesson: "Lección", activity: "Tarjeta de actividad", materials: "Para imprimir", worksheet: "Hoja de trabajo", key: "Clave", checks: "Comprobaciones", play: "Reproducir", pause: "Pausa",
      activityStep: "Lea la tarjeta. Es para el adulto que dirige la actividad: qué reunir, qué hacer y qué observar.",
      materialsStep: "Imprima estas páginas. Recorte las piezas por las líneas punteadas.",
      activityNote: "Para el adulto que dirige la actividad. Un programa revisó sus cuentas, pero no lo que pide a los niños: léala antes de usarla.",
      materialsNote: "Imprima estas páginas, en cartulina si tiene. Cada página empieza en una hoja nueva.",
      back: "Atrás", next: "Siguiente", restart: "Reiniciar", step: "Paso", of: "de",
      allOk: "Un programa calculó y comprobó cada respuesta.",
      allOkMixed: "Un programa calculó y comprobó cada respuesta comprobable. Las tareas abiertas no tienen respuesta para comprobar.",
      allOkOpen: "Todas las tareas de esta página son abiertas: ningún programa comprobó ninguna respuesta.",
      notOk: "Algunas respuestas no se comprobaron. La hoja y la clave se ocultan hasta corregirlas.",
      print: "Para imprimir, use el comando Imprimir del navegador. Si está viendo el archivo en el chat, ábralo primero en una pestaña del navegador.",
      forGap: "Materiales para esta dificultad:", steps: ["Presente la lección a la clase o al estudiante.",
        "Imprima la hoja de trabajo. Los estudiantes muestran su trabajo en la cuadrícula debajo de cada problema.", "Corríjala con la clave de respuestas."],
      sheetNote: "Imprima una para cada estudiante. Muestran su trabajo en la cuadrícula debajo de cada problema y escriben la respuesta en la línea.",
      youngSteps: ["Presente la lección a la clase o al niño.",
        "Imprima la hoja de trabajo. Lea cada instrucción en voz alta. El niño responde en la hoja.", "Revísela con la clave de respuestas, que muestra la hoja terminada."],
      youngSheetNote: "Imprima una para cada niño. Lea cada instrucción en voz alta. El niño responde en la hoja: encierra, traza una línea, dibuja o escribe un número en el cuadro.",
      book: "Libro", bookSteps: ["Presente la lección a la clase o al niño.",
        "Imprima el libro. En cada página, lea en voz alta la línea del cuento y luego la instrucción. El niño responde en la página.",
        "Revise cada página con las respuestas al final del libro, que muestran cada página terminada."],
      bookNote: "Imprima el libro entero o las páginas que necesite. En cada página, lea en voz alta la línea del cuento y la instrucción. El niño responde en la página: colorea, encierra, traza una línea, dibuja o escribe un número en el cuadro.",
      drillSteps: ["Presente la lección a la clase o al estudiante.",
        "Imprima la hoja de práctica. Los estudiantes escriben cada respuesta en su línea en el tiempo dado.", "Corríjala con la clave. Cada estudiante anota su puntaje en la tabla, para igualarlo o superarlo la próxima vez."],
      drillSheetNote: "Imprima una para cada estudiante. Escriben cada respuesta en su línea en el tiempo dado y luego su puntaje en la tabla al pie.",
      studentSteps: ["Mira la lección.", "Resuelve cada problema y muestra tu trabajo en papel. Tu maestro tiene las respuestas.", ""],
      studentNote: "Muestra tu trabajo en papel, o imprime esta página y trabaja en ella.",
      keyNote: "Para el maestro. Un programa calculó y comprobó cada respuesta al crear esta página.",
      keyNoteMixed: "Para el maestro. Un programa calculó las respuestas comprobadas de esta clave al crear esta página. Ningún programa revisó las tareas abiertas: lea el razonamiento del estudiante.",
      keyNoteOpen: "Para el maestro. Ningún programa revisó las respuestas de esta clave. Lea el razonamiento del estudiante.",
      allLook: "Cada respuesta coincidió con su comprobación, pero nada comprobó algo de este material. Revise:",
      lookKey: "Revise antes de usar esta clave. Cada respuesta coincidió con su comprobación, pero nada comprobó un número que entró en la comprobación o en un dibujo, o una línea del texto no cuadra. La pestaña Comprobaciones dice cuál. Revise:",
      lookExample: "el ejemplo resuelto", lookProblem: "problema", lookActivity: "tarjeta de actividad", lookMaterial: "página para imprimir", lookPack: "el título o el enfoque del material",
      noMath: "No se pudieron dibujar las matemáticas de esta página: la página las dibuja con un programa que carga de internet, y no pudo alcanzarlo. Mientras tanto se ven como código, por ejemplo \\frac{1}{2}. Conéctese a internet y abra la página otra vez antes de imprimir." }
  };

  // The words the page still says as it runs, once it is built: its lesson's buttons, and that its math could not be
  // drawn. A page to answer on screen adds what it says of a typed answer (web/onscreen_draw.js).
  var LIVE = ["play", "pause", "back", "next", "restart", "step", "of", "noMath"];

  // The page, from its pack and the results of its checks. options.lesson: the page plays a lesson or a story.
  // options.layout: a book's own layout (layout.js). Each tab is drawn in each language the page shows, and side by
  // side where it shows two; a tab that cannot be drawn says why in its place, as the page once said it.
  function page(pack, results, options) {
    options = options || {};
    var checks = results || [];
    var TABS = Pages.tabsOf(pack, !!options.lesson), asks = TABS.indexOf("worksheet") >= 0;
    var langs = Pages.languages(pack);
    var opening = pack.default_lang === "both" && langs.length === 2 ? "both" : langs.indexOf(pack.default_lang) >= 0 ? pack.default_lang : langs[0];
    var theme = Themes.resolve(pack.theme);
    // A sheet for young children has no grid to show work in: an adult reads it aloud, and the child answers on the page.
    // A book is such pages, one activity to a page, and its tab says so. A drill sheet has none either: each fact has a
    // line for its answer, and the score goes on a chart.
    var young = pack.sheet === "young" || pack.sheet === "book", book = pack.sheet === "book", drill = pack.sheet === "drill";
    // A page for students: its worksheet with none of the pack's answers on the page, or a box to answer each problem
    // on screen (on_screen, drawn by web/onscreen_draw.js, which the build loads for it alone). Neither has a key or the
    // checks.
    var forStudents = pack.for === "students", answering = Pages.onScreen(pack);
    var askedItems = [];
    (pack.problem || []).forEach(function (problem) {
      if (!problem) { return; }
      if (Array.isArray(problem.part) && problem.part.length) {
        problem.part.forEach(function (part) { if (part) { askedItems.push(part); } });
      } else {
        askedItems.push(problem);
      }
    });
    var hasOpen = askedItems.some(function (item) { return !!item.open; }) ||
      (pack.problem || []).some(function (problem) { return !!(problem && problem.open); });
    var hasChecked = askedItems.some(function (item) { return !item.open; });
    var keyNoteKey = !hasOpen ? "keyNote" : hasChecked ? "keyNoteMixed" : "keyNoteOpen";
    var allOkKey = !hasOpen ? "allOk" : hasChecked ? "allOkMixed" : "allOkOpen";
    var seenIds = {}, dupId = false;
    checks.forEach(function (r) {
      if (!r || r.words || r.id === undefined) { return; }
      if (Object.prototype.hasOwnProperty.call(seenIds, r.id)) { dupId = true; }
      seenIds[r.id] = true;
    });
    var ok = !dupId && checks.every(function (r) { return r.ok; });
    var found = Pages.fromChecks(checks);
    var modes = {};
    (langs.length === 2 ? langs.concat(["both"]) : langs).forEach(function (mode) {
      modes[mode] = drawn(mode);
    });
    var formats = formatList();
    var out = {
      tabs: TABS, langs: langs, opening: opening,
      // "drawn": a page for students to work on paper, whose build confirmed every answer. "failed": an answer was not
      // confirmed. "look": every answer matched, and a person still has something to look at before the key is used.
      status: forStudents && !answering ? "drawn" : !ok ? "failed" : doubted(langs[0]).length ? "look" : "ok",
      theme: { name: theme.name, emblem: theme.emblem, font: Themes.fontLink(theme), lesson: Themes.lessonColors(theme),
               css: Themes.cssVariables(theme).replace(":root", ".kit-theme") + "\n" + Pages.sheetCss(theme, pack.paper, pack.layout, pack) },
      names: names(),
      modes: modes,
      ui: live(),
      order: pack.written_in
    };
    if (formats) { out.formats = formats; }
    if (answering) {
      // What a typed answer is graded against, and the hints a wrong try shows, in each of the pack's languages.
      var typed = answering.data(pack, checks, langs);
      out.results = typed.results;
      out.hints = typed.hints;
    }
    return out;

    function first(mode) { return mode === "both" ? langs[0] : mode; }
    function words(mode) { return UI[first(mode)] || UI.en; }
    function tabName(mode, name) { return words(mode)[book && name === "worksheet" ? "book" : name]; }
    function live() {
      var out = {};
      langs.forEach(function (l) {
        out[l] = {};
        LIVE.forEach(function (key) { out[l][key] = (UI[l] || UI.en)[key]; });
        var more = answering ? answering.live(l) : {};
        Object.keys(more).forEach(function (key) { out[l][key] = more[key]; });
      });
      return out;
    }
    function formatList() {
      if (langs.length !== 2) { return null; }
      function keyOf(marks) {
        if (!marks) { return "default"; }
        return JSON.stringify([marks.decimal, marks.thousands, marks.digits ? marks.digits.join("") : ""]);
      }
      var k0 = keyOf(Core.marksIn(pack.numbers, langs[0])), k1 = keyOf(Core.marksIn(pack.numbers, langs[1]));
      if (k0 === k1) { return null; }
      return langs.map(function (l) {
        return { lang: l, name: Pages.languageName(pack, l), sample: Core.localMarks("1,234.5", Core.marksIn(pack.numbers, l)) };
      });
    }
    function names() {
      var out = {};
      if (langs.length < 2) { return out; }
      langs.forEach(function (l) { out[l] = Pages.languageName(pack, l); });
      out.both = langs.join(" + ").toUpperCase();
      return out;
    }

    function drawn(mode) {
      var ui = words(mode), l = first(mode), second = mode === "both" ? langs[1] : null, title = pack.title || {};
      var bits = [];
      if (pack.grade !== undefined) { bits.push(Pages.gradeName(l, pack.grade, Pages.wordsFor(pack, l))); }
      if (Pages.cited(pack).length) { bits.push(Pages.cited(pack).join(", ")); }
      bits.push(Pages.themeWord(theme, pack, l, "theme"));
      var tabs = {};
      TABS.forEach(function (name) { tabs[name] = tabName(mode, name); });
      var one = { lang: l, title: Pages.rich(title[l] || ""), subtitle: second && title[second] ? Pages.rich(title[second]) : "",
                  meta: bits.join(" · "), tabs: tabs, guide: guide(mode) };
      // The activity card and the pages to print hold no answers.
      [["activity", Pages.activityCards], ["materials", Pages.materials]].forEach(function (kind) {
        if (TABS.indexOf(kind[0]) < 0) { return; }
        try { one[kind[0]] = '<p class="kit-sheet-note">' + ui[kind[0] + "Note"] + "</p>" + kind[1](pack, mode); }
        catch (error) { one[kind[0]] = '<p class="kit-bad">' + Pages.esc(error.message) + "</p>"; }
      });
      if (asks) {
        ["worksheet", "key"].forEach(function (kind) {
          if (TABS.indexOf(kind) < 0) { return; }
          if (!ok) { one[kind] = '<p class="kit-bad">' + ui.notOk + "</p>"; return; }
          var look = doubted(mode);
          // A key with a doubt in it does not say every answer was confirmed: it says where to look again.
          var note = kind === "key" && look.length ? '<p class="kit-sheet-note kit-look">' + Pages.esc(ui.lookKey + " " + look.join(", ") + ".") + "</p>" :
            kind === "worksheet" && answering ? answering.note(pack, l) :
            '<p class="kit-sheet-note">' + ui[kind !== "worksheet" ? keyNoteKey : forStudents && !young ? "studentNote" :
              book ? "bookNote" : young ? "youngSheetNote" : drill ? "drillSheetNote" : "sheetNote"] + "</p>";
          try {
            one[kind] = note + (kind !== "worksheet" ? Pages.answerKey(pack, mode, found.traps, found.kept) :
              Pages.worksheet(pack, mode, found.kept, options.layout ? { layout: options.layout } : undefined));
          } catch (error) { one[kind] = '<p class="kit-bad">' + Pages.esc(error.message) + "</p>"; }
        });
      }
      if (TABS.indexOf("checks") >= 0) {
        one.checks = report(mode);
        one.print = '<p class="kit-note">' + ui.print + "</p>";
      }
      return one;
    }

    function guide(mode) {
      // One step for each thing the pack has, in the order of its tabs: the lesson, the card, the pages, the sheet, the key.
      var ui = words(mode);
      var all = answering ? answering.steps(first(mode)) :
        ui[forStudents ? "studentSteps" : book ? "bookSteps" : young ? "youngSteps" : drill ? "drillSteps" : "steps"], steps = [], tabsFor = [];
      [["lesson", all[0]], ["activity", ui.activityStep], ["materials", ui.materialsStep], ["worksheet", all[1]], ["key", all[2]]].forEach(function (step) {
        if (TABS.indexOf(step[0]) >= 0) { tabsFor.push(step[0]); steps.push(step[1]); }
      });
      var focus = pack.focus && !forStudents ? Pages.rich(pack.focus[first(mode)] || "") : "";
      return (focus ? '<p class="gap"><b>' + ui.forGap + "</b> " + focus + "</p>" : "") +
        "<ol>" + steps.map(function (text, i) {
          return '<li><button type="button" class="kit-link" data-tab="' + tabsFor[i] + '">' + tabName(mode, tabsFor[i]) + "</button> " + Pages.esc(text) + "</li>";
        }).join("") + "</ol>";
    }

    // The problems a person should look at again, as the sheet numbers them: each answer matched, but its check used
    // a number the problem does not state, a number was typed onto the key's picture, or a line of its words does not
    // add up. And the words outside the problems, an activity card's or a page to print's, by their number.
    function doubted(mode) {
      var ui = words(mode);
      return checks.filter(function (r) { return r.ok && (r.doubts || []).length; }).map(function (r) {
        if (r.words) {
          var card = /^(activity|material) (\d+)$/.exec(r.id);
          return card ? ui[card[1] === "activity" ? "lookActivity" : "lookMaterial"] + " " + card[2] : r.id === "the pack" ? ui.lookPack : r.id;
        }
        var at = (pack.problem || []).map(function (p) { return p.id; }).indexOf(r.of || r.id);
        return /^example\d*$/.test(r.id) || at < 0 ? ui.lookExample : ui.lookProblem + " " + (at + 1) + (r.part || "");
      });
    }
    function formOf(id) {
      var problem = (pack.problem || []).filter(function (p) { return p.id === id; })[0];
      return problem && problem.form ? " · " + Pages.esc(problem.form) : "";
    }

    // The Checks tab: what was confirmed, what the gap gives, and what to look at again. The page adds its lesson's
    // report below it as the lesson plays.
    function report(mode) {
      var ui = words(mode), look = ok && doubted(mode).length;
      return '<p class="' + (look ? "kit-look" : ok ? "kit-ok" : "kit-bad") + '">' +
        Pages.esc(look ? ui.allLook + " " + doubted(mode).join(", ") + "." : ok ? ui[allOkKey] : ui.notOk) + "</p>" +
        '<ul class="kit-list">' + checks.map(function (r) {
          // In this list a gap's answer is read as plain words: x ≥ 7/2, where the key typesets it.
          var gives = r.traps !== undefined ? r.traps : r.trap !== undefined ? [r.trap] : [];
          var trap = r.ok && gives.length ? "; the gap gives " + gives.map(function (one) {
            // What a gap gives is in each language where the answer is.
            var said = one && typeof one === "object" ? Object.keys(one).map(function (language) { return one[language]; }).join(" / ") : String(one);
            return Pages.esc(Core.plainMath(said));
          }).join("; ") : "";
          // A fact the check took as known, and a number it used that the problem does not state: for a person to look at.
          var known = r.ok && (r.known || []).length ? "; takes as known: " + Pages.esc(r.known.join(", ")) : "";
          var doubts = r.ok && (r.doubts || []).length ? '<br><span class="kit-doubt">Look again: ' + Pages.esc(r.doubts.join(" ")) + "</span>" : "";
          return '<li class="' + (r.ok ? "ok" : "bad") + '">' + (r.id ? "<b>" + Pages.esc(r.id) + "</b>" + formOf(r.of || r.id) + " " : "") +
            (!r.ok ? Pages.esc(r.notes.join(" ")) : r.words ? "its math was read" + doubts : r.open ? "open: no answer to check, the teacher reads the response" + doubts :
              "confirmed" + trap + known + doubts) + "</li>";
        }).join("") + "</ul>";
    }
  }

  // A lesson plan's page, from its data (src/lesson_plan.py) and the results of its checks: the quick check written
  // again with its numbers in their places and its picture beside it, each teaching figure, the picture beside the
  // quick check in the layouts that show one, and the answer as a key prints it. Each is { html, css } or null.
  function plan(data, results) {
    var asked = (data.problem || [])[0], out = { results: results || [], quick: null, visuals: [], thumb: null, answer: null, errors: [] };
    // A picture that cannot be drawn is left out, and said, as the page once said it in its console.
    function tried(draw) {
      try { return draw(); } catch (error) { out.errors.push(String(error && error.message || error)); return null; }
    }
    if (asked && (asked.given || asked.figure)) { out.quick = tried(function () { return Pages.planQuick(asked, data.langs); }); }
    (data.visuals || []).forEach(function (figure) { out.visuals.push(figure ? tried(function () { return Pages.planVisual(figure, data.langs); }) : null); });
    if (asked && asked.figure) { out.thumb = tried(function () { return Pages.planVisual(asked.figure, data.langs); }); }
    // The answer is printed as a key prints it, so one that is math is typeset: 2√3, and not its LaTeX.
    var result = out.results[0];
    if (asked && result && result.ok) { out.answer = Pages.answerValue(asked, data.langs[0]); }
    return out;
  }

  return { page: page, plan: plan, UI: UI };
});

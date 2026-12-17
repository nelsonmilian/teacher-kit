// What a pack's page shows, drawn when the page is built: its header, its guide, each of its tabs in each language
// the page shows, and the report of its checks. The page itself (web/app.js) puts these in place and carries none of
// the engine that drew them: only a page with a box to answer on screen carries the engine, to read what is typed. A
// lesson or a story it plays had its math worked out and its texts read when the page was built.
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
      allOk: "Every answer was worked out by code and matched.", notOk: "Some answers were not confirmed. The worksheet and key are hidden until they are fixed.",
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
      onScreenSteps: ["Watch the lesson.", "Work each problem on paper, then type the answer in its box and press Check. A wrong try shows a hint, where there is one.", ""],
      studentNote: "Show your work on paper, or print this page and work on it.", onScreenNote: "Type each answer in its box and press Check. A wrong try shows a hint, where there is one.",
      decimal: "You have the right value. Write it as a decimal.",
      money: "You have the right value. Write it as an amount of money, with its currency sign.",
      fraction: "You have the right value. Write it as a fraction.",
      scientific: "You have the right value. Use scientific notation and check the number of significant figures.",
      mixed: "You have the right value. Write a whole number and a proper fraction.",
      expanded: "You have the right value. Expand and combine like terms.",
      writeModel: "Model", writeAnswer: "Solution", writeMeaning: "What does it represent?", showMethod: "See the steps",
      rate: "Degrees Celsius per hour", hours: "Hours", temperature: "Degrees Celsius",
      price: "Dollars per ticket", totalCost: "Total dollars", tickets: "Number of tickets",
      writeEndpoint: "Endpoint", writeDirection: "Shade", writeDot: "Point", open: "Open", closed: "Closed", left: "Left", rightRay: "Right",
      model: "Check your model. Write the original quantities on the two sides before solving.",
      meaning: "Check which quantity the unknown represents.",
      graph: "Check the endpoint, the direction and whether the point is included.",
      isolated: "Write the letter alone on one side and a number on the other.",
      factored: "You have the right value. Write it in factored form.",
      simplify: "You have the right value. Simplify the fraction.",
      denominator: "You have the right value. Use a denominator of {}.",
      checkTyped: "Check", right: "Right!", notYet: "Not yet. Try again.", typedLabel: "Your answer to problem", hint: "Hint",
      keyNote: "For the teacher. Every answer here was worked out by code and matched when this page was built.",
      allLook: "Every answer matched its check, but something in this pack was checked by nothing. Look again at:",
      lookKey: "Look again before you use this key. Each answer matched its check, but a number that went into the check or onto a picture was checked by nothing, or a line of the words does not add up. The Checks tab says which. Look again at:",
      lookExample: "the worked example", lookProblem: "problem", lookActivity: "activity card", lookMaterial: "page to print", lookPack: "the title or focus of the pack",
      cannotCheck: "The answers could not be checked in this viewer, so the key is hidden. Open the page file in a browser to see it. The worksheet has no answers on it.",
      noMath: "The math on this page could not be drawn: the page draws it with a typesetter it loads from the internet, and could not reach it. Until it can, math shows as code, such as \\frac{1}{2}. Connect to the internet and open the page again before you print." },
    es: { lesson: "Lección", activity: "Tarjeta de actividad", materials: "Para imprimir", worksheet: "Hoja de trabajo", key: "Clave", checks: "Comprobaciones", play: "Reproducir", pause: "Pausa",
      activityStep: "Lea la tarjeta. Es para el adulto que dirige la actividad: qué reunir, qué hacer y qué observar.",
      materialsStep: "Imprima estas páginas. Recorte las piezas por las líneas punteadas.",
      activityNote: "Para el adulto que dirige la actividad. Un programa revisó sus cuentas, pero no lo que pide a los niños: léala antes de usarla.",
      materialsNote: "Imprima estas páginas, en cartulina si tiene. Cada página empieza en una hoja nueva.",
      back: "Atrás", next: "Siguiente", restart: "Reiniciar", step: "Paso", of: "de",
      allOk: "Un programa calculó y comprobó cada respuesta.", notOk: "Algunas respuestas no se comprobaron. La hoja y la clave se ocultan hasta corregirlas.",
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
      onScreenSteps: ["Mira la lección.", "Resuelve cada problema en papel, escribe la respuesta en su casilla y pulsa Comprobar. Un intento fallido muestra una pista, si la hay.", ""],
      studentNote: "Muestra tu trabajo en papel, o imprime esta página y trabaja en ella.", onScreenNote: "Escribe cada respuesta en su casilla y pulsa Comprobar. Un intento fallido muestra una pista, si la hay.",
      decimal: "El valor es correcto. Escríbelo como decimal.",
      money: "El valor es correcto. Escríbelo como una cantidad de dinero, con su signo de moneda.",
      fraction: "El valor es correcto. Escríbelo como fracción.",
      scientific: "El valor es correcto. Usa la notación científica y revisa las cifras significativas.",
      mixed: "El valor es correcto. Escribe un número entero y una fracción propia.",
      expanded: "El valor es correcto. Desarrolla y combina los términos semejantes.",
      writeModel: "Modelo", writeAnswer: "Solución", writeMeaning: "¿Qué representa?", showMethod: "Ver los pasos",
      rate: "Grados Celsius por hora", hours: "Horas", temperature: "Grados Celsius",
      price: "Dólares por entrada", totalCost: "Costo total en dólares", tickets: "Número de entradas",
      writeEndpoint: "Extremo", writeDirection: "Sombreado", writeDot: "Punto", open: "Abierto", closed: "Cerrado", left: "Izquierda", rightRay: "Derecha",
      model: "Revisa tu modelo. Escribe las cantidades originales en ambos lados antes de resolver.",
      meaning: "Revisa qué cantidad representa la incógnita.",
      graph: "Revisa el extremo, la dirección y si se incluye el punto.",
      isolated: "Escribe la letra sola en un lado y un número en el otro.",
      factored: "El valor es correcto. Escribe la expresión factorizada.",
      simplify: "El valor es correcto. Simplifica la fracción.",
      denominator: "El valor es correcto. Usa {} como denominador.",
      checkTyped: "Comprobar", right: "¡Correcto!", notYet: "Todavía no. Inténtalo otra vez.", typedLabel: "Tu respuesta al problema", hint: "Pista",
      keyNote: "Para el maestro. Un programa calculó y comprobó cada respuesta al crear esta página.",
      allLook: "Cada respuesta coincidió con su comprobación, pero nada comprobó algo de este material. Revise:",
      lookKey: "Revise antes de usar esta clave. Cada respuesta coincidió con su comprobación, pero nada comprobó un número que entró en la comprobación o en un dibujo, o una línea del texto no cuadra. La pestaña Comprobaciones dice cuál. Revise:",
      lookExample: "el ejemplo resuelto", lookProblem: "problema", lookActivity: "tarjeta de actividad", lookMaterial: "página para imprimir", lookPack: "el título o el enfoque del material",
      cannotCheck: "No se pudieron comprobar las respuestas en este visor, así que la clave está oculta. Abra el archivo en un navegador para verla. La hoja de trabajo no tiene respuestas.",
      noMath: "No se pudieron dibujar las matemáticas de esta página: la página las dibuja con un programa que carga de internet, y no pudo alcanzarlo. Mientras tanto se ven como código, por ejemplo \\frac{1}{2}. Conéctese a internet y abra la página otra vez antes de imprimir." }
  };

  // The words the page still says as it runs, once it is built: its lesson's buttons, what it says of an answer typed
  // on screen, and that its math could not be drawn.
  var LIVE = ["play", "pause", "back", "next", "restart", "step", "of", "checkTyped", "right", "notYet", "typedLabel", "hint", "cannotCheck",
    "writeModel", "writeAnswer", "writeMeaning", "showMethod", "rate", "hours", "temperature", "price", "totalCost", "tickets",
    "writeEndpoint", "writeDirection", "writeDot", "open", "closed", "left", "rightRay", "model", "meaning", "graph",
    "noMath", "decimal", "money", "fraction", "scientific", "mixed", "expanded", "factored", "isolated", "simplify", "denominator"];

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
    // on screen (on_screen). Neither has a key or the checks.
    var forStudents = pack.for === "students", onScreen = !!pack.on_screen;
    var ok = checks.every(function (r) { return r.ok; });
    var found = Pages.fromChecks(checks);
    var modes = {};
    (langs.length === 2 ? langs.concat(["both"]) : langs).forEach(function (mode) {
      modes[mode] = drawn(mode);
    });
    var out = {
      tabs: TABS, langs: langs, opening: opening,
      // "drawn": a page for students to work on paper, whose build confirmed every answer. "failed": an answer was not
      // confirmed. "look": every answer matched, and a person still has something to look at before the key is used.
      status: forStudents && !onScreen ? "drawn" : !ok ? "failed" : doubted(langs[0]).length ? "look" : "ok",
      theme: { name: theme.name, emblem: theme.emblem, font: Themes.fontLink(theme), lesson: Themes.lessonColors(theme),
               css: Themes.cssVariables(theme).replace(":root", ".kit-theme") + "\n" + Pages.sheetCss(theme, pack.paper, pack.layout) },
      names: names(),
      modes: modes,
      ui: live(),
      order: pack.written_in
    };
    if (onScreen) {
      // What a typed answer is graded against, and the hints a wrong try shows, in each of the pack's languages.
      out.results = checks;
      out.hints = {};
      langs.forEach(function (l) {
        out.hints[l] = {};
        (pack.problem || []).forEach(function (problem) { out.hints[l][problem.id] = Pages.hintsOf(problem, l); });
      });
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
      });
      return out;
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
            '<p class="kit-sheet-note">' + ui[kind !== "worksheet" ? "keyNote" : forStudents && !young ? (onScreen ? "onScreenNote" : "studentNote") :
              book ? "bookNote" : young ? "youngSheetNote" : drill ? "drillSheetNote" : "sheetNote"] + "</p>";
          if (kind === "worksheet" && onScreen && pack.problem.every(function (p) { return p.math && ["isolate","power_roots"].includes(p.math.operation); })) {
            note = "";
          }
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
      var all = ui[forStudents ? (onScreen ? "onScreenSteps" : "studentSteps") : book ? "bookSteps" : young ? "youngSteps" : drill ? "drillSteps" : "steps"], steps = [], tabsFor = [];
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
        Pages.esc(look ? ui.allLook + " " + doubted(mode).join(", ") + "." : ok ? ui.allOk : ui.notOk) + "</p>" +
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

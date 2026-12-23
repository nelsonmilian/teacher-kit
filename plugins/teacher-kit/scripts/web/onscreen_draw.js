// Answering on screen, as the build draws it: a box under each answer a program can tell is right, its styles, what
// the page says of an answer typed in it, and the hints a wrong try shows. It is tier 2 of docs/architecture-tiers.md:
// kept as it is, and offered to no one. The build loads this file only for a page built with --on-screen
// (src/check_answers.mjs, for src/build_page.py), and it plugs into the sheets there (KitPages.answerOnScreen): no
// other page is drawn with any of it, and a pack that asks for it is not drawn without it. The page reads the box with
// web/onscreen.js. Taking answering on screen away is deleting the two files, the flag that loads them and the tests
// that ask the box.
//
// Runs under Node, in src/check_answers.mjs --page, after core.js, themes.js, figures.js, pages.js and view.js.
(function (root, factory) {
  var api = factory(root.KitPages || (typeof require === "function" ? require("./pages.js") : null));
  if (typeof module === "object" && module.exports) { module.exports = api; }
  root.KitOnScreenDraw = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function (Pages) {
  "use strict";

  // The page's own words for answering on screen, in English or Spanish: the steps and the note of a page to answer
  // on screen, and what it says of a typed answer. The sheets are in the pack's languages.
  var WORDS = {
    en: {
      onScreenSteps: ["Watch the lesson.", "Work each problem on paper, then type the answer in its box and press Check. A wrong try shows a hint, where there is one.", ""],
      onScreenNote: "Type each answer in its box and press Check. A wrong try shows a hint, where there is one.",
      integer: "You have the right value. Write it as an integer.",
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
      equation: "You have an equivalent equation. Write it in the form the problem asks for.",
      factored: "You have the right value. Write it in factored form.",
      simplify: "You have the right value. Simplify the fraction.",
      denominator: "You have the right value. Use a denominator of {}.",
      checkTyped: "Check", right: "Right!", notYet: "Not yet. Try again.", enterAnswer: "Enter an answer first.", numberFormat: "Number format", writtenIn: "Written in {}. Edit this answer or switch back to {} to check it.", typedLabel: "Your answer to problem", hint: "Hint",
      cannotCheck: "The answers could not be checked in this viewer, so the key is hidden. Open the page file in a browser to see it. The worksheet has no answers on it."
    },
    es: {
      onScreenSteps: ["Mira la lección.", "Resuelve cada problema en papel, escribe la respuesta en su casilla y pulsa Comprobar. Un intento fallido muestra una pista, si la hay.", ""],
      onScreenNote: "Escribe cada respuesta en su casilla y pulsa Comprobar. Un intento fallido muestra una pista, si la hay.",
      integer: "El valor es correcto. Escríbelo como un número entero.",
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
      equation: "Tienes una ecuación equivalente. Escríbela en la forma que pide el problema.",
      factored: "El valor es correcto. Escribe la expresión factorizada.",
      simplify: "El valor es correcto. Simplifica la fracción.",
      denominator: "El valor es correcto. Usa {} como denominador.",
      checkTyped: "Comprobar", right: "¡Correcto!", notYet: "Todavía no. Inténtalo otra vez.", enterAnswer: "Escribe una respuesta primero.", numberFormat: "Formato de números", writtenIn: "Escrito en {}. Edita esta respuesta o vuelve a {} para comprobarla.", typedLabel: "Tu respuesta al problema", hint: "Pista",
      cannotCheck: "No se pudieron comprobar las respuestas en este visor, así que la clave está oculta. Abra el archivo en un navegador para verla. La hoja de trabajo no tiene respuestas."
    }
  };
  // The words the page says as it runs (web/onscreen.js): all of them but the steps and the note.
  var LIVE = ["checkTyped", "right", "notYet", "enterAnswer", "numberFormat", "writtenIn", "typedLabel", "hint", "cannotCheck",
    "writeModel", "writeAnswer", "writeMeaning", "showMethod", "rate", "hours", "temperature", "price", "totalCost", "tickets",
    "writeEndpoint", "writeDirection", "writeDot", "open", "closed", "left", "rightRay", "model", "meaning", "graph",
    "integer", "decimal", "money", "fraction", "scientific", "mixed", "expanded", "factored", "isolated", "equation", "simplify", "denominator"];
  function words(l) { return WORDS[l] || WORDS.en; }

  return Pages.answerOnScreen(function (inside) {
    var esc = inside.esc, writer = inside.writer, solutionSteps = inside.solutionSteps;

    // On a page for students to answer on screen (on_screen), a box for each answer a program can tell is right, a
    // button, and room for what it says and for a hint. The page's own controls name them. None of it prints.
    function lessonBox(pack, item, languages) {
      var task = item.math, fields = [];
      function field(name, label, choices) {
        var control = choices ?
          '<select class="typed-' + name + '"><option value="">—</option>' + choices.map(function (value) {
            return '<option value="' + value + '" data-ui="' + (value === "right" ? "rightRay" : value) + '"></option>';
          }).join("") + "</select>" :
          '<input type="text" class="typed-' + name + '" autocomplete="off" spellcheck="false" maxlength="512">';
        fields.push('<label><span data-ui="' + label + '"></span>' + control + "</label>");
      }
      if (task.prompt && task.prompt !== "symbols") { field("model", "writeModel"); }
      field("answer", "writeAnswer");
      if (task.prompt === "tickets") { field("meaning", "writeMeaning", ["totalCost","price","tickets"]); }
      if (task.prompt === "temperature") { field("meaning", "writeMeaning", ["rate","hours","temperature"]); }
      if (task.graph) {
        field("at", "writeEndpoint");
        field("direction", "writeDirection", ["left","right"]);
        field("dot", "writeDot", ["open","closed"]);
      }
      return '<div class="on-screen linear-response" data-item="' + esc(item.id) + '">' +
        '<div class="linear-fields">' + fields.join("") + "</div>" +
        '<button type="button" class="check-typed"></button><span class="said" aria-live="polite"></span><div class="hints-shown"></div>' +
        '<details hidden><summary data-ui="showMethod"></summary>' + solutionSteps(pack, item, languages, {}) + "</details></div>";
    }
    function box(pack, item, languages) {
      if (item.open || item.proof || item.varies || item.answer === undefined) { return ""; }
      if (item.math && ["isolate","power_roots"].includes(item.math.operation)) { return lessonBox(pack, item, languages); }
      return '<div class="on-screen" data-item="' + esc(item.id) + '"><input type="text" autocomplete="off" spellcheck="false">' +
        '<button type="button" class="check-typed"></button><span class="said" aria-live="polite"></span><div class="hints-shown"></div></div>';
    }
    // A problem's hints in one language, written as the sheet writes them, for a page that shows them one at a time.
    function hintsOf(problem, l) {
      var write = writer(problem);
      return ((problem.hints || {})[l] || []).map(function (hint) { return write.rich(hint); });
    }
    // A page whose every problem is solved in steps (isolate, power_roots) is answered on screen step by step: its
    // parts for paper are not shown, and it needs no note.
    function stepByStep(pack) {
      return pack.problem.every(function (p) { return p.math && ["isolate","power_roots"].includes(p.math.operation); });
    }

    return {
      box: box,
      hintsOf: hintsOf,
      // The sheet's classes, before its layout's.
      classes: function (pack) {
        var cls = [];
        if (stepByStep(pack)) {
          cls.push("linear-screen");
          if (!(pack.langs || []).some(function (l) { return ((pack.words || {})[l] || {}).directions; })) {
            cls.push("paper-directions");
          }
        }
        return cls;
      },
      // The styles of the box, among the sheet's, before its one-problem-per-page layout's. None of it prints.
      css: [
        ".kit-sheet .on-screen { display: flex; flex-wrap: wrap; align-items: center; gap: .08in; margin-top: .08in; }",
        ".kit-sheet .on-screen input { font: 600 12pt/1.2 var(--body); width: 1.7in; padding: .05in .09in; border: 1.5px solid var(--ink); border-radius: 6px; }",
        ".kit-sheet .linear-fields { display: flex; flex: 1 1 100%; align-items: flex-end; flex-wrap: wrap; gap: .1in; }",
        ".kit-sheet .linear-fields label { display: grid; flex: 1 0 1.2in; min-width: 0; gap: .04in; font: 600 10pt/1.35 var(--body); }",
        ".kit-sheet .linear-fields input, .kit-sheet .linear-fields select { font: 500 12pt/1.2 var(--body); color: var(--ink); background: white; width: 100%; min-width: 0; box-sizing: border-box; height: .4in; border: 1px solid var(--ink); border-radius: 6px; padding: 0 .07in; }",
        ".kit-sheet .linear-fields label:has(.typed-meaning) { flex-basis: 2in; }",
        ".kit-sheet .linear-response details { flex: 1 1 100%; font-size: 11pt; }",
        ".kit-sheet .linear-response summary { color: var(--accent); cursor: pointer; font-weight: 600; }",
        "@media screen { .kit-sheet .body:has(.linear-response) :is(.work, .answer-line) { display: none; } }",
        "@media screen { .kit-sheet.linear-screen :is(.masthead,.strip,.who), .kit-sheet.linear-screen.paper-directions .directions { display: none; } }",
        "@media print { .kit-sheet .student-ray { display: none; } }",
        ".kit-sheet .on-screen button { font: 600 10pt/1 var(--body); padding: .07in .14in; border: 0; border-radius: 6px; background: var(--accent); color: #FFFFFF; cursor: pointer; }",
        ".kit-sheet .on-screen .said { font: 600 10pt/1.2 var(--body); }",
        ".kit-sheet .on-screen[data-right=yes] .said { color: #1D6B43; }",
        ".kit-sheet .on-screen[data-right=no] .said { color: #A23B2A; }",
        ".kit-sheet .on-screen .hints-shown { flex-basis: 100%; font-size: 10pt; color: var(--muted); }",
        ".kit-sheet ol.drill .fact:has(+ .on-screen) { flex: none; white-space: nowrap; }",
        ".kit-sheet ol.drill .on-screen { flex: 1 1 0; min-width: 0; flex-wrap: nowrap; gap: .05in; margin: 0; }",
        ".kit-sheet ol.drill .on-screen input { flex: 1 1 0; width: auto; min-width: .4in; }",
        ".kit-sheet ol.drill .on-screen button { padding: .07in .09in; }",
        ".kit-number-format { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin: 8px 0 10px; font: 600 10pt/1.2 var(--body); color: var(--ink); }",
        ".kit-number-format .kit-nf-label { color: var(--muted); }",
        ".kit-number-format button { font: 600 9.5pt/1.2 var(--body); padding: 4px 10px; border: 1.5px solid var(--grid-strong); border-radius: 6px; background: #FFFFFF; color: var(--ink); cursor: pointer; }",
        ".kit-number-format button[aria-pressed=true] { background: var(--accent); border-color: var(--accent); color: #FFFFFF; }",
        ".kit-number-format-note { font-weight: 500; }",
        "@media print { .kit-sheet .on-screen, .kit-number-format { display: none; } }"
      ],
      // The page's steps (lesson, worksheet), and the note above its worksheet, in the page's first language.
      steps: function (l) { return words(l).onScreenSteps; },
      note: function (pack, l) { return stepByStep(pack) ? "" : '<p class="kit-sheet-note">' + words(l).onScreenNote + "</p>"; },
      live: function (l) {
        var out = {};
        LIVE.forEach(function (key) { out[key] = words(l)[key]; });
        return out;
      },
      // What a typed answer is graded against, and the hints a wrong try shows, in each of the pack's languages.
      data: function (pack, checks, langs) {
        var hints = {};
        langs.forEach(function (l) {
          hints[l] = {};
          (pack.problem || []).forEach(function (problem) { hints[l][problem.id] = hintsOf(problem, l); });
        });
        return { results: checks, hints: hints };
      }
    };
  });
});

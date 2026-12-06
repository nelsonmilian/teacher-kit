// The page: header, tabs (lesson, activity card, pages to print, worksheet, answer key, checks: whichever the pack
// has), language, and the answer checks.
// Data comes from the page itself: the pack in the kit-pack script element, the lesson (if any) in window.KIT_LESSON,
// or a story lesson in window.KIT_STORY, played on the story stage (web/stage.js), which has the same interface.
(function () {
  "use strict";

  var Core = window.KitCore, Themes = window.KitThemes, Pages = window.KitPages, Lesson = window.KitLesson;
  var pack = JSON.parse(document.getElementById("kit-pack").textContent);
  var isStory = typeof window.KIT_STORY === "function";
  var lessonFn = isStory ? window.KIT_STORY : typeof window.KIT_LESSON === "function" ? window.KIT_LESSON : null;
  var root = document.documentElement;
  var $ = function (id) { return document.getElementById(id); };
  var theme, checks = null, checkedWith = null, renderLatex = null, player = null;
  var TABS = Pages.tabsOf(pack, !!lessonFn), asks = TABS.indexOf("worksheet") >= 0;
  var asked = (location.hash || "").replace("#", "");
  // The pack's one or two languages. The page opens in the first, or side by side if the builder asked for "both".
  var langs = Pages.languages(pack);
  var opening = pack.default_lang === "both" && langs.length === 2 ? "both" : langs.indexOf(pack.default_lang) >= 0 ? pack.default_lang : langs[0];
  var state = { tab: TABS.indexOf(asked) >= 0 ? asked : TABS[0], lang: opening };

  var UI = {
    en: { lesson: "Lesson", activity: "Activity card", materials: "To print", worksheet: "Worksheet", key: "Answer key", checks: "Checks", play: "Play", pause: "Pause",
      activityStep: "Read the card. It is for the adult who leads the activity: what to gather, what to do and what to watch for.",
      materialsStep: "Print these pages. Cut the pieces apart where the lines are dashed.",
      activityNote: "For the adult who leads the activity. No program checks an activity: read it through before you use it.",
      materialsNote: "Print these pages, on card if you have it. Each page starts on a new sheet of paper.",
      back: "Back", next: "Next", restart: "Restart", step: "Step", of: "of", checking: "Checking every answer.",
      allOk: "Every answer was worked out by code and matched.", notOk: "Some answers were not confirmed. The worksheet and key are hidden until they are fixed.",
      print: "To print, use your browser's Print command. If you are viewing it in chat, open the file in a browser tab first.",
      forGap: "Materials for this gap:", steps: ["Present the lesson to the class or the student.",
        "Print the worksheet. Students show their work in the grid under each problem.", "Mark it with the answer key."],
      sheetNote: "Print one for each student. They show their work in the grid under each problem and write the answer on the line.",
      youngSteps: ["Present the lesson to the class or the child.",
        "Print the worksheet. Read each direction aloud. The child answers on the page.", "Check it against the answer key, which shows the page finished."],
      youngSheetNote: "Print one for each child. Read each direction aloud. The child answers on the page: circling, drawing a line, drawing, or writing one number in the box.",
      keyNote: "For the teacher. Every answer here was worked out by code and matched when this page opened.",
      allLook: "Every answer matched its check, but something in this pack was checked by nothing. Look again at:",
      lookKey: "Look again before you use this key. Each answer matched its check, but a number that went into the check or onto a picture was checked by nothing. The Checks tab says which. Look again at:",
      lookExample: "the worked example", lookProblem: "problem",
      cannotCheck: "The answers could not be checked in this viewer, so the key is hidden. Open the page file in a browser to see it. The worksheet has no answers on it." },
    es: { lesson: "Lección", activity: "Tarjeta de actividad", materials: "Para imprimir", worksheet: "Hoja de trabajo", key: "Clave", checks: "Comprobaciones", play: "Reproducir", pause: "Pausa",
      activityStep: "Lea la tarjeta. Es para el adulto que dirige la actividad: qué reunir, qué hacer y qué observar.",
      materialsStep: "Imprima estas páginas. Recorte las piezas por las líneas punteadas.",
      activityNote: "Para el adulto que dirige la actividad. Ningún programa revisa una actividad: léala antes de usarla.",
      materialsNote: "Imprima estas páginas, en cartulina si tiene. Cada página empieza en una hoja nueva.",
      back: "Atrás", next: "Siguiente", restart: "Reiniciar", step: "Paso", of: "de", checking: "Comprobando cada respuesta.",
      allOk: "Un programa calculó y comprobó cada respuesta.", notOk: "Algunas respuestas no se comprobaron. La hoja y la clave se ocultan hasta corregirlas.",
      print: "Para imprimir, use el comando Imprimir del navegador. Si está viendo el archivo en el chat, ábralo primero en una pestaña del navegador.",
      forGap: "Materiales para esta dificultad:", steps: ["Presente la lección a la clase o al estudiante.",
        "Imprima la hoja de trabajo. Los estudiantes muestran su trabajo en la cuadrícula debajo de cada problema.", "Corríjala con la clave de respuestas."],
      sheetNote: "Imprima una para cada estudiante. Muestran su trabajo en la cuadrícula debajo de cada problema y escriben la respuesta en la línea.",
      youngSteps: ["Presente la lección a la clase o al niño.",
        "Imprima la hoja de trabajo. Lea cada instrucción en voz alta. El niño responde en la hoja.", "Revísela con la clave de respuestas, que muestra la hoja terminada."],
      youngSheetNote: "Imprima una para cada niño. Lea cada instrucción en voz alta. El niño responde en la hoja: encierra, traza una línea, dibuja o escribe un número en el cuadro.",
      keyNote: "Para el maestro. Un programa calculó y comprobó cada respuesta al abrir esta página.",
      allLook: "Cada respuesta coincidió con su comprobación, pero nada comprobó algo de este material. Revise:",
      lookKey: "Revise antes de usar esta clave. Cada respuesta coincidió con su comprobación, pero nada comprobó un número que entró en la comprobación o en un dibujo. La pestaña Comprobaciones dice cuál. Revise:",
      lookExample: "el ejemplo resuelto", lookProblem: "problema",
      cannotCheck: "No se pudieron comprobar las respuestas en este visor, así que la clave está oculta. Abra el archivo en un navegador para verla. La hoja de trabajo no tiene respuestas." }
  };
  // The page's own controls are in English or Spanish; the sheets are in the pack's languages.
  function first() { return state.lang === "both" ? langs[0] : state.lang; }
  function ui(key) { return (UI[first()] || UI.en)[key]; }
  // A sheet for young children has no grid to show work in: an adult reads it aloud, and the child answers on the page.
  var young = pack.sheet === "young";

  /* ---------- answer checks ---------- */

  // In a worker, off the page, with sval where eval is forbidden: see web/checks.js.
  function runChecks() { return window.KitChecks.run(pack, $("kit-core").textContent); }

  /* ---------- drawing ---------- */

  function setTheme() {
    theme = Themes.resolve(pack.theme);
    var vars = Themes.cssVariables(theme).replace(":root", ".kit-theme");
    $("kit-sheet-css").textContent = vars + "\n" + Pages.sheetCss(theme);
    root.classList.add("kit-theme", "theme-" + theme.name);
    $("kit-emblem").innerHTML = theme.emblem;
    var link = document.createElement("link");
    link.rel = "stylesheet"; link.href = Themes.fontLink(theme);
    document.head.appendChild(link);
  }

  function header() {
    var title = pack.title || {}, l = first(), second = state.lang === "both" ? langs[1] : null;
    $("kit-title").innerHTML = Pages.rich(title[l] || "");
    $("kit-subtitle").innerHTML = second && title[second] ? Pages.rich(title[second]) : "";
    var bits = [];
    if (pack.grade !== undefined) { bits.push(Pages.gradeName(l, pack.grade, Pages.wordsFor(pack, l))); }
    if (Pages.cited(pack).length) { bits.push(Pages.cited(pack).join(", ")); }
    bits.push(Pages.themeWord(theme, pack, l, "theme"));
    $("kit-meta").textContent = bits.join(" · ");
  }

  function guide() {
    // One step for each thing the pack has, in the order of its tabs: the lesson, the card, the pages, the sheet, the key.
    var all = ui(young ? "youngSteps" : "steps"), steps = [], tabsFor = [];
    [["lesson", all[0]], ["activity", ui("activityStep")], ["materials", ui("materialsStep")], ["worksheet", all[1]], ["key", all[2]]].forEach(function (step) {
      if (TABS.indexOf(step[0]) >= 0) { tabsFor.push(step[0]); steps.push(step[1]); }
    });
    var focus = pack.focus ? Pages.rich(pack.focus[first()] || "") : "";
    $("kit-guide").innerHTML = (focus ? '<p class="gap"><b>' + ui("forGap") + "</b> " + focus + "</p>" : "") +
      "<ol>" + steps.map(function (text, i) {
        return '<li><button type="button" class="kit-link" data-tab="' + tabsFor[i] + '">' + ui(tabsFor[i]) + "</button> " + Pages.esc(text) + "</li>";
      }).join("") + "</ol>";
  }

  function tabs() {
    var names = TABS;
    $("kit-tabs").innerHTML = names.map(function (name) {
      return '<button type="button" role="tab" data-tab="' + name + '" aria-selected="' + (state.tab === name) + '">' + ui(name) + "</button>";
    }).join("");
    ["lesson", "activity", "materials", "worksheet", "key", "checks"].forEach(function (name) { $("kit-panel-" + name).hidden = state.tab !== name; });
    root.dataset.kitTab = state.tab;
  }

  // One button per language, and one for both side by side. A pack in one language needs none.
  function langButtons() {
    var box = $("kit-langs");
    box.hidden = langs.length < 2;
    var choices = langs.length < 2 ? [] : langs.concat(["both"]);
    box.innerHTML = choices.map(function (l) {
      var name = l === "both" ? langs.join(" + ").toUpperCase() : Pages.languageName(pack, l);
      return '<button type="button" data-lang="' + l + '" aria-pressed="' + (l === state.lang) + '">' + Pages.esc(name) + "</button>";
    }).join("");
    root.lang = first();
  }

  function typesetIn(container) {
    if (!renderLatex) { return Promise.resolve(); }
    return Pages.typeset(container, renderLatex);
  }

  // The activity card and the pages to print. They hold no answers, so they do not wait for the checks.
  function hands() {
    [["activity", Pages.activityCards], ["materials", Pages.materials]].forEach(function (kind) {
      if (TABS.indexOf(kind[0]) < 0) { return; }
      var box = $("kit-" + kind[0]);
      try { box.innerHTML = '<p class="kit-sheet-note">' + ui(kind[0] + "Note") + "</p>" + kind[1](pack, state.lang); }
      catch (error) { box.innerHTML = '<p class="kit-bad">' + Pages.esc(error.message) + "</p>"; return; }
      typesetIn(box).then(function () { if (!asks && renderLatex) { root.dataset.kitTypeset = "done"; } });
    });
  }

  function sheets() {
    hands();
    if (!asks) { return; }
    var ok = checks && checks.every(function (r) { return r.ok; });
    var unchecked = checkedWith === "error";
    ["worksheet", "key"].forEach(function (kind) {
      var box = $("kit-" + kind);
      if (!checks) { box.innerHTML = '<p class="kit-wait">' + ui("checking") + "</p>"; return; }
      if (unchecked && kind === "key") { box.innerHTML = '<p class="kit-bad">' + ui("cannotCheck") + "</p>"; return; }
      if (!ok && !unchecked) { box.innerHTML = '<p class="kit-bad">' + ui("notOk") + "</p>"; return; }
      // A key with a doubt in it does not say every answer was confirmed: it says where to look again.
      var note = kind === "key" && doubted().length ? '<p class="kit-sheet-note kit-look">' + Pages.esc(ui("lookKey") + " " + doubted().join(", ") + ".") + "</p>" :
        '<p class="kit-sheet-note">' + ui(kind !== "worksheet" ? "keyNote" : young ? "youngSheetNote" : "sheetNote") + "</p>";
      if (unchecked && kind === "worksheet") { note += '<p class="kit-sheet-note kit-bad">' + ui("cannotCheck") + "</p>"; }
      try { box.innerHTML = note + (kind === "worksheet" ? Pages.worksheet(pack, state.lang, kept()) : Pages.answerKey(pack, state.lang, traps(), kept())); }
      catch (error) { box.innerHTML = '<p class="kit-bad">' + Pages.esc(error.message) + "</p>"; return; }
      typesetIn(box).then(function () { box.dataset.typeset = "done"; root.dataset.kitTypeset = "done"; });
    });
  }

  // What the gap gives on each problem with a trap, worked out by the checks, for the key.
  function traps() {
    var out = {};
    (checks || []).forEach(function (r) { if (r.trap !== undefined) { out[r.id] = r.trap; } });
    return out;
  }
  // What each problem's check kept on the way, by id, for the steps of its solution.
  function kept() {
    var out = {};
    (checks || []).forEach(function (r) { if (r.kept) { out[r.id] = r.kept; } });
    return out;
  }
  // The problems a person should look at again, as the sheet numbers them: each answer matched, but its check used
  // a number the problem does not state, or a number was typed onto the key's picture.
  function doubted() {
    return (checks || []).filter(function (r) { return r.ok && (r.doubts || []).length; }).map(function (r) {
      var at = (pack.problem || []).map(function (p) { return p.id; }).indexOf(r.id);
      return r.id === "example" || at < 0 ? ui("lookExample") : ui("lookProblem") + " " + (at + 1);
    });
  }
  function formOf(id) {
    var problem = (pack.problem || []).filter(function (p) { return p.id === id; })[0];
    return problem && problem.form ? " · " + Pages.esc(problem.form) : "";
  }

  function checkReport() {
    var parts = [];
    if (!checks) { parts.push('<p class="kit-wait">' + ui("checking") + "</p>"); }
    else {
      var ok = checks.every(function (r) { return r.ok; }), look = ok && doubted().length;
      parts.push('<p class="' + (look ? "kit-look" : ok ? "kit-ok" : "kit-bad") + '">' +
        Pages.esc(look ? ui("allLook") + " " + doubted().join(", ") + "." : ok ? ui("allOk") : ui("notOk")) + "</p>");
      parts.push('<ul class="kit-list">' + checks.map(function (r) {
        // In this list a gap's answer is read as plain words: x ≥ 7/2, where the key typesets it.
        var trap = r.ok && r.trap !== undefined ? "; the gap gives " + Pages.esc(window.KitCore.plainMath(r.trap)) : "";
        // A fact the check took as known, and a number it used that the problem does not state: for a person to look at.
        var known = r.ok && (r.known || []).length ? "; takes as known: " + Pages.esc(r.known.join(", ")) : "";
        var doubts = r.ok && (r.doubts || []).length ? '<br><span class="kit-doubt">Look again: ' + Pages.esc(r.doubts.join(" ")) + "</span>" : "";
        return '<li class="' + (r.ok ? "ok" : "bad") + '"><b>' + Pages.esc(r.id) + "</b>" + formOf(r.id) + " " +
          (r.open ? "open: no answer to check, the teacher reads the response" : r.ok ? "confirmed" + trap + known + doubts : Pages.esc(r.notes.join(" "))) + "</li>";
      }).join("") + "</ul>");
    }
    if (lessonFn && player) {
      var s = player.lastState || {};
      parts.push("<h3>Lesson</h3>");
      if (s.error) { parts.push('<p class="kit-bad">Stopped: ' + Pages.esc(s.error) + "</p>"); }
      parts.push('<p>Confirmed by code before it was shown: ' + ((s.confirmed || []).length ? Pages.esc(s.confirmed.join("; ")) : "nothing yet") + ".</p>");
      var problems = s.problems || [];
      parts.push(problems.length
        ? '<p class="kit-bad">Layout check found:</p><ul class="kit-list">' + problems.map(function (p) {
            return '<li class="bad">Step ' + p.step + ": " + p.kind + " · " + Pages.esc(p.what.join(" | ")) + "</li>"; }).join("") + "</ul>"
        : '<p class="kit-ok">Layout check: nothing overlaps or runs off the stage' + (s.state === "done" ? "." : " so far.") + "</p>");
    }
    parts.push('<p class="kit-note">' + ui("print") + "</p>");
    $("kit-checks").innerHTML = parts.join("");
  }

  function controls(s) {
    var playing = s.state === "playing" && !s.paused;
    $("kit-play").textContent = s.state === "done" ? ui("restart") : playing ? ui("pause") : ui("play");
    $("kit-back").textContent = ui("back");
    $("kit-next").textContent = ui("next");
    $("kit-step").textContent = s.step ? ui("step") + " " + s.step + (s.total ? " " + ui("of") + " " + s.total : "") : "";
    $("kit-lesson-status").textContent = s.error ? "Stopped: " + s.error : s.problems.length ? "Layout check: " + s.problems.length + " problem(s). See Checks." : "";
    $("kit-lesson-status").className = s.error || s.problems.length ? "kit-bad" : "";
    root.dataset.kitLesson = s.state;
    root.dataset.kitLayout = s.problems.length ? "problems" : "ok";
    root.dataset.kitStep = String(s.step);
  }

  function startLesson() {
    if (!lessonFn) { return; }
    player = new (isStory ? window.KitStage : Lesson).Player({
      stage: $("kit-stage"), caption: $("kit-caption"), lesson: lessonFn, core: Core, lang: state.lang, langs: langs,
      colors: Themes.lessonColors(theme),
      onState: function (s) { player.lastState = s; controls(s); if (state.tab === "checks") { checkReport(); } }
    });
    player.start().catch(function (error) {
      $("kit-lesson-status").textContent = "The animation could not start here: " + (error && error.message || error);
      $("kit-lesson-status").className = "kit-bad";
      root.dataset.kitLesson = "failed";
    });
  }

  function redraw() { header(); guide(); tabs(); langButtons(); sheets(); checkReport(); }

  /* ---------- events ---------- */

  document.addEventListener("click", function (event) {
    var tab = event.target.closest("[data-tab]");
    if (tab) {
      state.tab = tab.dataset.tab; tabs();
      try { history.replaceState(null, "", "#" + state.tab); } catch (e) { /* not allowed here */ }
      if (state.tab === "checks") { checkReport(); }
      return;
    }
    var lang = event.target.closest("button[data-lang]");
    if (lang && lang.dataset.lang !== state.lang) {
      state.lang = lang.dataset.lang; redraw();
      if (player) { player.setLang(state.lang); }
      return;
    }
    if (!player) { return; }
    if (event.target.closest("#kit-play")) {
      var s = player.lastState || {};
      if (s.state === "done") { player.restart(); } else if (s.state === "playing" && !s.paused) { player.pause(); } else { player.play(); }
    }
    if (event.target.closest("#kit-next")) { player.stepNext(); }
    if (event.target.closest("#kit-back")) { player.back(); }
  });

  /* ---------- start ---------- */

  setTheme();
  redraw();
  startLesson();
  runChecks().then(function (outcome) {
    var results = outcome.results;
    checks = results;
    root.dataset.kitCheckedWith = outcome.how;
    checkedWith = outcome.how;
    // "look": every answer matched, and a person still has something to look at before the key is used.
    root.dataset.kitChecks = !results.every(function (r) { return r.ok; }) ? "failed" : doubted().length ? "look" : "ok";
    sheets(); checkReport();
  });
  // Math on the sheets is typeset with manim-web's own MathJax, so the page loads one math engine.
  window.KitTypeset.load().then(function (render) {
    renderLatex = render;
    ["worksheet", "key"].forEach(function (kind) {
      var box = $("kit-" + kind);
      typesetIn(box).then(function () { if (checks) { box.dataset.typeset = "done"; root.dataset.kitTypeset = "done"; } });
    });
    ["activity", "materials"].forEach(function (kind) {
      typesetIn($("kit-" + kind)).then(function () { if (!asks) { root.dataset.kitTypeset = "done"; } });
    });
    var head = document.querySelector(".kit-head");
    typesetIn(head);
  }).catch(function () { root.dataset.kitTypeset = "unavailable"; });
})();

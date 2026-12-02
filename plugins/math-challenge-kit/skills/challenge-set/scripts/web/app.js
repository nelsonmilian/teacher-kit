// The page: header, tabs (lesson, worksheet, answer key, checks), language, and the answer checks.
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
  var TABS = (lessonFn ? ["lesson"] : []).concat(["worksheet", "key", "checks"]);
  var asked = (location.hash || "").replace("#", "");
  var state = { tab: TABS.indexOf(asked) >= 0 ? asked : TABS[0], lang: pack.default_lang || "en" };

  var UI = {
    en: { lesson: "Lesson", worksheet: "Worksheet", key: "Answer key", checks: "Checks", play: "Play", pause: "Pause",
      back: "Back", next: "Next", restart: "Restart", step: "Step", of: "of", checking: "Checking every answer.",
      allOk: "Every answer was worked out by code and matched.", notOk: "Some answers were not confirmed. The worksheet and key are hidden until they are fixed.",
      print: "To print, use your browser's Print command. Inside Claude, open the file in a browser tab first.",
      forGap: "Materials for this gap:", steps: ["Present the lesson to the class or the student.",
        "Print the worksheet. Students show their work in the grid under each problem.", "Mark it with the answer key."],
      stepsNoLesson: ["Print the worksheet. Students show their work in the grid under each problem.", "Mark it with the answer key."],
      sheetNote: "Print one for each student. They show their work in the grid under each problem and write the answer on the line.",
      keyNote: "For the teacher. Every answer here was worked out by code and matched when this page opened.",
      cannotCheck: "The answers could not be checked in this viewer, so the key is hidden. Open the page file in a browser to see it. The worksheet has no answers on it." },
    es: { lesson: "Lección", worksheet: "Hoja de trabajo", key: "Clave", checks: "Comprobaciones", play: "Reproducir", pause: "Pausa",
      back: "Atrás", next: "Siguiente", restart: "Reiniciar", step: "Paso", of: "de", checking: "Comprobando cada respuesta.",
      allOk: "Un programa calculó y comprobó cada respuesta.", notOk: "Algunas respuestas no se comprobaron. La hoja y la clave se ocultan hasta corregirlas.",
      print: "Para imprimir, use el comando Imprimir del navegador. Dentro de Claude, abra antes el archivo en una pestaña.",
      forGap: "Materiales para esta dificultad:", steps: ["Presente la lección a la clase o al estudiante.",
        "Imprima la hoja de trabajo. Los estudiantes muestran su trabajo en la cuadrícula debajo de cada problema.", "Corríjala con la clave de respuestas."],
      stepsNoLesson: ["Imprima la hoja de trabajo. Los estudiantes muestran su trabajo en la cuadrícula debajo de cada problema.", "Corríjala con la clave de respuestas."],
      sheetNote: "Imprima una para cada estudiante. Muestran su trabajo en la cuadrícula debajo de cada problema y escriben la respuesta en la línea.",
      keyNote: "Para el maestro. Un programa calculó y comprobó cada respuesta al abrir esta página.",
      cannotCheck: "No se pudieron comprobar las respuestas en este visor, así que la clave está oculta. Abra el archivo en un navegador para verla. La hoja de trabajo no tiene respuestas." }
  };
  function ui(key) { return UI[state.lang === "es" ? "es" : "en"][key]; }

  /* ---------- answer checks ---------- */

  // The checks run in a worker, so a check that never ends cannot freeze the page: it is stopped after 5 seconds.
  // Where the page's security rules forbid eval (some artifact viewers do), each check runs instead in sval,
  // a JavaScript interpreter that needs no eval, loaded from jsdelivr. The answers are judged the same way.
  var SVAL = "https://cdn.jsdelivr.net/npm/sval@0.6.12/dist/sval.min.js";
  var WORKER = [
    "var evalAllowed = true;",
    "try { new Function('return 1')(); } catch (e) { evalAllowed = false; }",
    "function interpreted(code) {",
    "  try {",
    "    var it = new Sval({ ecmaVer: 2019, sandBox: true });",
    "    it.import({ F: KitCore.F, range: KitCore.range, sum: KitCore.sum });",
    "    it.run('exports.answer = (function () {\\n' + code + '\\n})();');",
    "    return KitCore.judge(it.exports.answer);",
    "  } catch (e) { return { error: (e && e.message) || String(e) }; }",
    "}",
    "onmessage = function (e) {",
    "  if (!evalAllowed) { importScripts(e.data.sval); }",
    "  postMessage({ results: KitCore.checkPack(e.data.pack, evalAllowed ? undefined : interpreted), how: evalAllowed ? 'native' : 'sval' });",
    "};"
  ].join("\n");

  function runChecks() {
    return new Promise(function (resolve) {
      var worker;
      try {
        worker = new Worker(URL.createObjectURL(new Blob([$("kit-core").textContent + "\n" + WORKER], { type: "text/javascript" })));
      } catch (e) {
        resolve({ results: Core.checkPack(pack), how: "page" });   // no workers here: check in the page
        return;
      }
      var timer = setTimeout(function () {
        worker.terminate();
        resolve({ how: "stopped", results: pack.problem.map(function (p) {
          return { id: p.id, ok: false, notes: ["The checks were stopped after 5 seconds. One of them may never end."] }; }) });
      }, 5000);
      worker.onmessage = function (e) { clearTimeout(timer); worker.terminate(); resolve(e.data); };
      worker.onerror = function (e) { clearTimeout(timer); worker.terminate(); resolve({ how: "error", results: [{ id: "?", ok: false, notes: [e.message || "The checks could not run."] }] }); };
      worker.postMessage({ pack: pack, sval: SVAL });
    });
  }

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
    var en = (pack.title || {}).en || "", es = (pack.title || {}).es || "";
    $("kit-title").innerHTML = Pages.rich(state.lang === "es" ? es || en : en || es);
    $("kit-subtitle").innerHTML = state.lang === "both" && es ? Pages.rich(es) : "";
    var bits = [];
    if (pack.grade !== undefined) { bits.push((state.lang === "es" ? "Contenido de grado " : "Grade ") + pack.grade + (state.lang === "es" ? "" : " content")); }
    if ((pack.benchmarks || []).length) { bits.push(pack.benchmarks.join(", ")); }
    bits.push(theme.label[state.lang === "es" ? "es" : "en"]);
    $("kit-meta").textContent = bits.join(" · ");
  }

  function guide() {
    var steps = lessonFn ? ui("steps") : ui("stepsNoLesson"), tabsFor = lessonFn ? ["lesson", "worksheet", "key"] : ["worksheet", "key"];
    var focus = pack.focus ? Pages.rich(pack.focus[state.lang === "es" ? "es" : "en"] || pack.focus.en || "") : "";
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
    names.forEach(function (name) { $("kit-panel-" + name).hidden = state.tab !== name; });
    root.dataset.kitTab = state.tab;
  }

  function langButtons() {
    document.querySelectorAll("[data-lang]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.lang === state.lang)); });
    root.lang = state.lang === "es" ? "es" : "en";
  }

  function typesetIn(container) {
    if (!renderLatex) { return Promise.resolve(); }
    return Pages.typeset(container, renderLatex);
  }

  function sheets() {
    var ok = checks && checks.every(function (r) { return r.ok; });
    var unchecked = checkedWith === "error";
    ["worksheet", "key"].forEach(function (kind) {
      var box = $("kit-" + kind);
      if (!checks) { box.innerHTML = '<p class="kit-wait">' + ui("checking") + "</p>"; return; }
      if (unchecked && kind === "key") { box.innerHTML = '<p class="kit-bad">' + ui("cannotCheck") + "</p>"; return; }
      if (!ok && !unchecked) { box.innerHTML = '<p class="kit-bad">' + ui("notOk") + "</p>"; return; }
      var note = '<p class="kit-sheet-note">' + ui(kind === "worksheet" ? "sheetNote" : "keyNote") + "</p>";
      if (unchecked && kind === "worksheet") { note += '<p class="kit-sheet-note kit-bad">' + ui("cannotCheck") + "</p>"; }
      try { box.innerHTML = note + (kind === "worksheet" ? Pages.worksheet(pack, state.lang) : Pages.answerKey(pack, state.lang)); }
      catch (error) { box.innerHTML = '<p class="kit-bad">' + Pages.esc(error.message) + "</p>"; return; }
      typesetIn(box).then(function () { box.dataset.typeset = "done"; root.dataset.kitTypeset = "done"; });
    });
  }

  function checkReport() {
    var parts = [];
    if (!checks) { parts.push('<p class="kit-wait">' + ui("checking") + "</p>"); }
    else {
      var ok = checks.every(function (r) { return r.ok; });
      parts.push('<p class="' + (ok ? "kit-ok" : "kit-bad") + '">' + (ok ? ui("allOk") : ui("notOk")) + "</p>");
      parts.push('<ul class="kit-list">' + checks.map(function (r) {
        return '<li class="' + (r.ok ? "ok" : "bad") + '"><b>' + Pages.esc(r.id) + "</b> " + (r.ok ? "confirmed" : Pages.esc(r.notes.join(" "))) + "</li>";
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
      stage: $("kit-stage"), caption: $("kit-caption"), lesson: lessonFn, core: Core, lang: state.lang,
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
    var lang = event.target.closest("[data-lang]");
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
    root.dataset.kitChecks = results.every(function (r) { return r.ok; }) ? "ok" : "failed";
    sheets(); checkReport();
  });
  // Math on the sheets is typeset with manim-web's own MathJax, so the page loads one math engine.
  Lesson.loadManim().then(function (M) {
    renderLatex = M.renderLatexToSVG;
    ["worksheet", "key"].forEach(function (kind) {
      var box = $("kit-" + kind);
      typesetIn(box).then(function () { if (checks) { box.dataset.typeset = "done"; root.dataset.kitTypeset = "done"; } });
    });
    var head = document.querySelector(".kit-head");
    typesetIn(head);
  }).catch(function () { root.dataset.kitTypeset = "unavailable"; });
})();

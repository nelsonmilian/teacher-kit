// The page: header, tabs (lesson, activity card, pages to print, worksheet, answer key, checks: whichever the pack
// has) and language. Each tab was drawn, in each language, when the page was built, after its answers were checked
// (src/check_answers.mjs --page, web/view.js): the page puts them in place, typesets their math, plays the lesson and
// reads an answer typed on screen. It carries none of the engine that drew it.
// Data comes from the page itself: what was drawn in the kit-page script element, with its pictures in kit-images;
// for a box to answer on screen, the pack in kit-pack; the lesson (if any) in window.KIT_LESSON, or a story lesson in
// window.KIT_STORY, played on the story stage (web/stage.js), which has the same interface. A lesson's or a story's
// math was worked out when the page was built: the player gets the values that came out, and the texts the build read,
// which are all it shows.
(function () {
  "use strict";

  var Core = window.KitCore, Lesson = window.KitLesson;
  var $ = function (id) { return document.getElementById(id); };
  // A long picture is carried once, and put back wherever a tab shows it.
  var images = JSON.parse($("kit-images").textContent);
  var page = JSON.parse($("kit-page").textContent.replace(/@kit-image:(\d+)@/g, function (all, at) { return images[Number(at)]; }));
  var pack = $("kit-pack") ? JSON.parse($("kit-pack").textContent) : {};
  var isStory = typeof window.KIT_STORY === "function";
  var lessonFn = isStory ? window.KIT_STORY : typeof window.KIT_LESSON === "function" ? window.KIT_LESSON : null;
  var root = document.documentElement;
  var renderLatex = null, player = null;
  // Set where the typesetter could not be loaded: the sheets then say that their math is not drawn.
  var noMath = false;
  var TABS = page.tabs, asks = TABS.indexOf("worksheet") >= 0;
  var asked = (location.hash || "").replace("#", "");
  // The page's one or two languages: the pack's, or the one or two the build picked from a pack in more. The page
  // opens in the first, or side by side if the builder asked for "both".
  var langs = page.langs;
  var state = { tab: TABS.indexOf(asked) >= 0 ? asked : TABS[0], lang: page.opening };
  var onScreen = !!page.results;

  // The page's own controls are in English or Spanish; the sheets are in the pack's languages.
  function first() { return state.lang === "both" ? langs[0] : state.lang; }
  function ui(key) { return (page.ui[first()] || page.ui[langs[0]])[key]; }
  // What the build drew for the language, or the two side by side, the page shows now.
  function drawn() { return page.modes[state.lang]; }
  function esc(text) {
    return String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  /* ---------- drawing ---------- */

  function setTheme() {
    $("kit-sheet-css").textContent = page.theme.css;
    root.classList.add("kit-theme", "theme-" + page.theme.name);
    $("kit-emblem").innerHTML = page.theme.emblem;
    var link = document.createElement("link");
    link.rel = "stylesheet"; link.href = page.theme.font;
    document.head.appendChild(link);
  }

  function header() {
    $("kit-title").innerHTML = drawn().title;
    $("kit-subtitle").innerHTML = drawn().subtitle;
    $("kit-meta").textContent = drawn().meta;
  }

  function guide() { $("kit-guide").innerHTML = drawn().guide; }

  function tabs() {
    var names = TABS;
    $("kit-tabs").innerHTML = names.map(function (name) {
      return '<button type="button" role="tab" data-tab="' + name + '" aria-selected="' + (state.tab === name) + '">' + drawn().tabs[name] + "</button>";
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
      return '<button type="button" data-lang="' + l + '" aria-pressed="' + (l === state.lang) + '">' + esc(page.names[l]) + "</button>";
    }).join("");
    root.lang = first();
  }

  function typesetIn(container) {
    if (!renderLatex) { mathNote(container); return Promise.resolve(); }
    return window.KitTypeset.typeset(container, renderLatex);
  }
  // Where the typesetter never loaded, a sheet with math on it says so at its top, in place of looking finished.
  function mathNote(container) {
    if (!noMath || !container || container.querySelector(".kit-no-math") || !container.querySelector(".tex:not(.done)")) { return; }
    container.insertAdjacentHTML("afterbegin", '<p class="kit-sheet-note kit-bad kit-no-math">' + esc(ui("noMath")) + "</p>");
  }

  // The activity card and the pages to print, the worksheet and the key, as the build drew them. A worksheet or a key
  // whose answers were not all confirmed was drawn as a line that says so.
  function sheets() {
    ["activity", "materials"].forEach(function (kind) {
      if (TABS.indexOf(kind) < 0) { return; }
      var box = $("kit-" + kind);
      box.innerHTML = drawn()[kind] || "";
      typesetIn(box).then(function () { if (!asks && renderLatex) { root.dataset.kitTypeset = "done"; } });
    });
    ["worksheet", "key"].forEach(function (kind) {
      var box = $("kit-" + kind);
      if (!asks || TABS.indexOf(kind) < 0) { box.innerHTML = ""; return; }
      box.innerHTML = drawn()[kind] || "";
      if (onScreen && kind === "worksheet") { labelTyped(box); }
      // The page says its math is done only where a typesetter drew it.
      typesetIn(box).then(function () { if (renderLatex) { box.dataset.typeset = "done"; root.dataset.kitTypeset = "done"; } });
    });
  }

  // The boxes to answer on screen, named in the page's language: each one says which problem it answers.
  function labelTyped(box) {
    var items = (pack.problem || []).map(function (p) { return p.id; });
    Array.prototype.forEach.call(box.querySelectorAll(".on-screen"), function (typed) {
      var id = typed.dataset.item, at = items.indexOf(id.split(".")[0]) + 1, letter = id.split(".")[1];
      if (typed.classList.contains("linear-response")) {
        typed.querySelectorAll("[data-ui]").forEach(function (node) { node.textContent = ui(node.dataset.ui); });
        typed.setAttribute("role","group");
        typed.setAttribute("aria-label",ui("typedLabel") + " " + at);
      } else {
        typed.querySelector("input").setAttribute("aria-label", ui("typedLabel") + " " + at + (letter ? " (" + letter + ")" : ""));
      }
      typed.querySelector(".check-typed").textContent = ui("checkTyped");
    });
  }
  function entered(typed, name) {
    var control = typed.querySelector(".typed-" + name);
    return control ? control.value : "";
  }
  // Use the printed ticks for the projection. Only this preview uses floating
  // point. The grader compares the written endpoint as an exact rational.
  function previewRay(typed) {
    var svg = typed.closest(".body").querySelector("svg.figure-line");
    if (!svg) { return; }
    var old = svg.querySelector(".student-ray");
    if (old) { old.remove(); }
    var direction = entered(typed,"direction"), dot = entered(typed,"dot");
    if (!direction || !dot) { return; }
    var item = pack.problem.find(function (p) { return p.id === typed.dataset.item; });
    var line = item.figure.line, ticks = svg.querySelectorAll(".tick"), at;
    try {
      var read = Core.readEndpoint(Core.fromLocal(entered(typed, "at"), Core.marksIn(pack.numbers, first())));
      if (!read) { return; }
      at = read.toNumber();
    } catch (error) { return; }
    if (!(at >= line[0] && at <= line[1]) || !ticks.length) { return; }
    var start = Number(ticks[0].getAttribute("x1")), end = Number(ticks[ticks.length-1].getAttribute("x1"));
    var x = start + (end-start) * (at-line[0]) / (line[1]-line[0]);
    var left = direction === "left", edge = left ? start-18 : end+18, tip = left ? edge-9 : edge+9;
    var g = document.createElementNS("http://www.w3.org/2000/svg", "g");
    g.setAttribute("class","student-ray");
    function draw(name, attrs) {
      var node = document.createElementNS(g.namespaceURI, name);
      Object.keys(attrs).forEach(function (key) { node.setAttribute(key, attrs[key]); });
      g.appendChild(node);
    }
    draw("line", {class:"heavy", x1:x, x2:edge, y1:0, y2:0});
    draw("polygon", {class:"arrow heavy-head", points:tip + ",0 " + edge + ",-5 " + edge + ",5"});
    draw("circle", {class:dot === "open" ? "end open" : "end", cx:x, cy:0, r:5.5});
    svg.appendChild(g);
  }
  // A student's answer, typed on screen: right, or not yet, with the problem's next hint after each try that is not.
  // It is read as the kit reads a stated answer, against the answer the checks confirmed when the page was built.
  function answerTyped(typed) {
    var id = typed.dataset.item, parts = id.split("."), problem = (pack.problem || []).filter(function (p) { return p.id === parts[0]; })[0];
    if (!problem || !Core) { return; }
    var item = parts[1] ? Core.partOf(problem, Core.PART_LETTERS.indexOf(parts[1])) : problem;
    var result = (page.results || []).find(function (r) { return r.id === id; });
    if (!result || !result.ok) { typed.querySelector(".said").textContent = ui("cannotCheck"); return; }
    var answer = typed.querySelector(".typed-answer") || typed.querySelector("input");
    var grade = Core.gradeTyped(Core.inLanguage(item, first()), answer.value,
      { model: entered(typed, "model"), meaning: entered(typed, "meaning"),
        shade: [entered(typed, "at"), entered(typed, "direction"), entered(typed, "dot")],
        numbers: pack.numbers, language: first(), sourceLanguage: (pack.langs || langs)[0], result: result, letters: pack.letters });
    var right = grade === "right", needsForm = grade && grade !== "notYet" && !right;
    var tries = Number(typed.dataset.tries || 0) + (right || needsForm ? 0 : 1);
    typed.dataset.tries = String(tries);
    typed.dataset.right = right ? "yes" : "no";
    var method = typed.querySelector("details");
    if (method) { method.hidden = !right; }
    typed.querySelector(".said").textContent = ui(grade || "notYet").replace("{}", (item.response || result.response || {}).denominator);
    var hints = (page.hints[first()] || {})[problem.id] || [], shown = typed.querySelector(".hints-shown");
    shown.innerHTML = right || needsForm ? "" : hints.slice(0, Math.min(tries, hints.length)).map(function (hint, n) {
      return "<p><b>" + esc(ui("hint")) + " " + (n + 1) + ".</b> " + hint + "</p>";
    }).join("");
    typesetIn(shown);
  }

  // The Checks tab: what the build's checks found, and the lesson's own report as it plays.
  function checkReport() {
    if (TABS.indexOf("checks") < 0) { return; }
    var parts = [drawn().checks || ""];
    if (lessonFn && player) {
      var s = player.lastState || {};
      parts.push("<h3>Lesson</h3>");
      if (s.error) { parts.push('<p class="kit-bad">Stopped: ' + esc(s.error) + "</p>"); }
      parts.push("<p>Confirmed by the Rust engine when the page was built: " + ((page.facts || []).length ? esc(page.facts.map(function (fact) { return fact.replace(/\.$/, ""); }).join("; ")) : "no facts declared") +
        ". Every text the lesson shows was read then too.</p>");
      var problems = s.problems || [];
      parts.push(problems.length
        ? '<p class="kit-bad">Layout check found:</p><ul class="kit-list">' + problems.map(function (p) {
            return '<li class="bad">Step ' + p.step + ": " + p.kind + " · " + esc(p.what.join(" | ")) + "</li>"; }).join("") + "</ul>"
        : '<p class="kit-ok">Layout check: nothing overlaps or runs off the stage' + (s.state === "done" ? "." : " so far.") + "</p>");
    }
    parts.push(drawn().print || "");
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
      stage: $("kit-stage"), caption: $("kit-caption"), lesson: lessonFn, values: page.values, read: page.read, lang: state.lang, langs: langs, order: page.order,
      colors: page.theme.lesson,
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

  document.addEventListener("input", function (event) {
    var typed = event.target.closest && event.target.closest(".linear-response");
    if (!typed) { return; }
    delete typed.dataset.right;
    typed.querySelector(".said").textContent = "";
    typed.querySelector("details").hidden = true;
    if (typed.querySelector(".typed-at")) { previewRay(typed); }
  });
  document.addEventListener("keydown", function (event) {
    var typed = event.key === "Enter" && event.target.tagName === "INPUT" && event.target.closest && event.target.closest(".on-screen");
    if (typed) { event.preventDefault(); answerTyped(typed); }
  });
  document.addEventListener("click", function (event) {
    var typed = event.target.closest(".on-screen .check-typed");
    if (typed) { answerTyped(typed.closest(".on-screen")); return; }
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
  // What the checks found when the page was built: "ok", "look" (every answer matched, and a person still has
  // something to look at before the key is used), "failed" (an answer was not confirmed), or "drawn" (a page for
  // students to work on paper, whose build confirmed every answer).
  root.dataset.kitChecks = page.status;
  root.dataset.kitCheckedWith = "build";
  redraw();
  startLesson();
  // The Checks tab says how the lesson is going once there is a lesson playing.
  checkReport();
  // Math on the sheets is typeset with manim-web's own MathJax, so the page loads one math engine.
  window.KitTypeset.load().then(function (render) {
    renderLatex = render;
    ["worksheet", "key"].forEach(function (kind) {
      var box = $("kit-" + kind);
      typesetIn(box).then(function () { if (asks) { box.dataset.typeset = "done"; root.dataset.kitTypeset = "done"; } });
    });
    ["activity", "materials"].forEach(function (kind) {
      typesetIn($("kit-" + kind)).then(function () { if (!asks) { root.dataset.kitTypeset = "done"; } });
    });
    var head = document.querySelector(".kit-head");
    typesetIn(head);
  }).catch(function () {
    root.dataset.kitTypeset = "unavailable";
    noMath = true;
    ["worksheet", "key", "activity", "materials"].forEach(function (kind) { mathNote($("kit-" + kind)); });
  });
})();

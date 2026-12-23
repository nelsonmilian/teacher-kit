// The page: header, tabs (lesson, activity card, pages to print, worksheet, answer key, checks: whichever the pack
// has) and language. Each tab was drawn, in each language, when the page was built, after its answers were checked
// (src/check_answers.mjs --page, web/view.js): the page puts them in place, typesets their math and plays the lesson.
// It carries none of the engine that drew it, and reads no answer: a page built to answer on screen loads
// web/onscreen.js before this file, and that reads what is typed.
// Data comes from the page itself: what was drawn in the kit-page script element, with its pictures in kit-images;
// the lesson (if any) in window.KIT_LESSON, or a story lesson in window.KIT_STORY, played on the story stage
// (web/stage.js), which has the same interface. A lesson's or a story's math was worked out when the page was built:
// the player gets the values that came out, and the texts the build read, which are all it shows.
(function () {
  "use strict";

  var Lesson = window.KitLesson;
  var $ = function (id) { return document.getElementById(id); };
  // A long picture is carried once, and put back wherever a tab shows it.
  var images = JSON.parse($("kit-images").textContent);
  var page = JSON.parse($("kit-page").textContent.replace(/@kit-image:(\d+)@/g, function (all, at) { return images[Number(at)]; }));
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
  var state = { tab: TABS.indexOf(asked) >= 0 ? asked : TABS[0], lang: page.opening, numberLang: page.opening === "both" ? langs[0] : page.opening };
  // A page built to answer on screen reads what is typed in web/onscreen.js, handed what it needs from here.
  var onScreen = window.KitOnScreen ? window.KitOnScreen({
    page: page, langs: langs, ui: ui, first: first, esc: esc, typesetIn: typesetIn,
    mode: function () { return state.lang; }, setNumberLang: setNumberLang
  }) : null;

  // The page's own controls are in English or Spanish; the sheets are in the pack's languages.
  function first() { return state.lang === "both" ? (page.formats ? state.numberLang : langs[0]) : state.lang; }
  function setNumberLang(l) {
    if (!page.formats || langs.indexOf(l) < 0 || state.numberLang === l) { return; }
    state.numberLang = l;
    root.lang = first();
    if (onScreen && onScreen.formatChanged) { onScreen.formatChanged($("kit-worksheet")); }
  }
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

  // Before a worksheet is printed: where a problem would only just not fit under the one before it, its room to work
  // in is made shorter, to no less than six tenths and an inch, so that it moves up and no page is left mostly
  // empty. This lays the sheet out, unseen, at the size of the paper and follows its pages. It changes only the
  // printed sheet, and only room to work in: a guess that is wrong costs a little of that room and nothing else.
  var LEAST = 0.6;
  function fitPages(box) {
    var list = box.querySelector("ol.problems[data-page]"), sheet = list && list.closest(".kit-sheet");
    if (!sheet || sheet.dataset.kind !== "worksheet") { return Promise.resolve(); }
    var fonts = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
    return Promise.all([fonts].concat(Array.prototype.map.call(sheet.querySelectorAll("img"), function (one) { return one.decode ? one.decode().catch(function () {}) : null; }))).then(function () {
      if (!sheet.isConnected) { return; }
      var size = list.dataset.page.split(" ").map(Number), high = size[1] * 96 - 6, probe = document.createElement("div");
      probe.style.cssText = "position: absolute; left: -10000px; top: 0; visibility: hidden; width: " + size[0] + "in;";
      probe.appendChild(sheet.cloneNode(true));
      document.body.appendChild(probe);
      try {
        var page = probe.querySelector(".sheet"), items = probe.querySelectorAll("ol.problems > li.problem"), real = list.children;
        page.style.cssText = "margin: 0; padding: 0; max-width: none; box-shadow: none;"; page.parentNode.style.padding = "0";
        var y = (items[0] ? items[0].getBoundingClientRect().top - page.getBoundingClientRect().top : 0) % high;
        Array.prototype.forEach.call(items, function (item, at) {
          var rooms = Array.prototype.slice.call(item.querySelectorAll(".work:not([data-fixed])")), full = rooms.map(function (one) { return one.offsetHeight; });
          function tall(share) {
            rooms.forEach(function (one, n) { one.style.height = Math.max(Math.min(full[n], 96), full[n] * share) + "px"; });
            return item.getBoundingClientRect().height;
          }
          var whole = tall(1);
          if (y + whole <= high) { y += whole; return; }
          if (y === 0 || !rooms.length || y + tall(LEAST) > high) { high = size[1] * 96 - 19; y = whole % high; return; }   // the running line takes a little of every page after the first
          var low = LEAST, top = 1, n;
          for (n = 0; n < 7; n++) { var middle = (low + top) / 2; if (y + tall(middle) <= high) { low = middle; } else { top = middle; } }
          y += tall(low);
          var own = real[at].querySelectorAll(".work:not([data-fixed])");
          rooms.forEach(function (one, n) { own[n].style.setProperty("--fit", Math.floor(one.offsetHeight) + "px"); });
        });
      } finally { probe.remove(); }
    }).catch(function () { /* the sheet prints with all its room, as it was drawn */ });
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
      if (onScreen && kind === "worksheet" && onScreen.capture) { onScreen.capture(box); }
      box.innerHTML = drawn()[kind] || "";
      if (onScreen && kind === "worksheet") { onScreen.drawn(box); }
      // The page says its math is done only where a typesetter drew it.
      typesetIn(box).then(function () { if (renderLatex) { return fitPages(box); } }).then(function () { if (renderLatex) { box.dataset.typeset = "done"; root.dataset.kitTypeset = "done"; } });
    });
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
      state.lang = lang.dataset.lang;
      if (state.lang !== "both") { state.numberLang = state.lang; }
      redraw();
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
      typesetIn(box).then(function () { return asks ? fitPages(box) : null; }).then(function () { if (asks) { box.dataset.typeset = "done"; root.dataset.kitTypeset = "done"; } });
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

// Answering on screen, as the page runs it: what a student types in the box under a problem (web/onscreen_draw.js
// drew it when the page was built) is read with web/core.js against the answer the build confirmed, and the page says
// right or not yet, with the problem's next hint after each try that is not. It is tier 2 of
// docs/architecture-tiers.md: kept as it is, and offered to no one. src/build_page.py puts this file, the engine and the
// pack (kit-pack) in a page only with --on-screen, before web/app.js, which hands it what it needs (KitOnScreen).
(function () {
  "use strict";

  // app: the page's data (page, langs) and its own helpers (ui, first, esc, typesetIn). What comes back names the
  // boxes of a worksheet the page has just put in place.
  window.KitOnScreen = function (app) {
    var Core = window.KitCore, page = app.page, langs = app.langs, ui = app.ui, first = app.first, esc = app.esc, typesetIn = app.typesetIn;
    var $ = function (id) { return document.getElementById(id); };
    var pack = $("kit-pack") ? JSON.parse($("kit-pack").textContent) : {};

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
      if (typed) { answerTyped(typed.closest(".on-screen")); }
    });

    return { drawn: labelTyped };
  };
})();

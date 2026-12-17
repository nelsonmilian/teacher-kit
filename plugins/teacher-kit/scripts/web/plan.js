// The lesson-plan page: the language buttons, the quick check's answer worked out by code, and the math typeset.
// The plan itself is already HTML (src/lesson_plan.py writes it). Its quick check was checked, and its pictures and
// answer drawn, when the page was built (src/check_answers.mjs --plan-page): they are in the kit-plan script element.
// When everything is done, <html> carries data-kit-checks ("ok", "look" or "failed") and data-kit-typeset ("done",
// or "unavailable" where the typesetter could not be loaded).
(function () {
  "use strict";
  if (!document.getElementById("kit-plan")) { return; }

  var data = JSON.parse(document.getElementById("kit-plan").textContent);
  var root = document.documentElement, $ = function (id) { return document.getElementById(id); };
  var lang = data.langs.length === 2 ? "both" : data.langs[0];

  function setLang(next) {
    lang = next;
    root.dataset.lang = lang;
    root.lang = lang === "both" ? data.langs[0] : lang;
    document.querySelectorAll("button[data-lang]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.lang === lang)); });
  }
  document.addEventListener("click", function (event) {
    var button = event.target.closest("button[data-lang]");
    if (button) { setLang(button.dataset.lang); }
  });
  setLang(lang);

  function esc(text) {
    return String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function say(key) {
    return data.langs.map(function (l) { return '<span lang="' + l + '">' + esc(data.words[l][key]) + "</span>"; }).join("");
  }
  function style(css) {
    var element = document.createElement("style");
    element.textContent = css;
    document.head.appendChild(element);
  }
  var drawn = data.drawn;
  (drawn.errors || []).forEach(function (error) { console.error(error); });

  // A quick check with given numbers or a picture is written again as a pack's page writes a problem: its numbers
  // in their places, math and all, and the picture beside it.
  if (drawn.quick && $("kit-plan-quick")) {
    $("kit-plan-quick").innerHTML = drawn.quick.html;
    style(drawn.quick.css);
  }

  // Optional visual teaching figures ([[visual]] with figure = { ... }) and quick-check thumbnails in visual layouts.
  var visualCssAdded = false;
  function mountVisual(slot, built) {
    if (!slot || !built) { return; }
    slot.innerHTML = built.html;
    if (!visualCssAdded && built.css) { style(built.css); visualCssAdded = true; }
  }
  (drawn.visuals || []).forEach(function (built, idx) {
    if (!built) { return; }
    document.querySelectorAll('[data-kit-visual="' + idx + '"]').forEach(function (slot) { mountVisual(slot, built); });
  });
  if (drawn.thumb) {
    document.querySelectorAll("[data-kit-quick-thumb]").forEach(function (slot) { mountVisual(slot, drawn.thumb); });
  }

  var typesetting = window.KitTypeset.load();
  var checked = Promise.resolve({ results: drawn.results }).then(function (outcome) {
    var result = outcome.results[0];
    root.dataset.kitCheckedWith = "build";
    // The rest of the plan's words: LaTeX that will not print, and an equation of numbers that does not hold.
    var lines = outcome.results.slice(1), unprinted = [], looked = [];
    lines.forEach(function (r) { unprinted = unprinted.concat(r.notes || []); looked = looked.concat(r.doubts || []); });
    var more = (unprinted.length ? ' <small class="bad">' + esc(unprinted.join(" ")) + "</small>" : "") +
      (looked.length ? ' <small class="look">Look again: ' + esc(looked.join(" ")) + "</small>" : "");
    if (result && result.ok) {
      // The answer is printed as a key prints it, so one that is math is typeset: 2√3, and not its LaTeX.
      $("kit-plan-answer-value").innerHTML = drawn.answer;
      $("kit-plan-answer").hidden = false;
      // A doubt is shown beside the answer, as on a pack's page: the answer matched, and a person looks again.
      var doubts = result.doubts || [];
      $("kit-plan-status").innerHTML = say("confirmed") + (doubts.length ? ' <small class="look">Look again: ' + esc(doubts.join(" ")) + "</small>" : "") + more;
      root.dataset.kitChecks = unprinted.length ? "failed" : doubts.length || looked.length ? "look" : "ok";
    } else {
      $("kit-plan-status").innerHTML = say("notOk") + (result ? " <small>" + esc(result.notes.join(" ")) + "</small>" : "") + more;
      $("kit-plan-status").classList.add("bad");
      root.dataset.kitChecks = "failed";
    }
  });

  // The answer is put on the page once it is confirmed, which may be after the plan's math is typeset: so the
  // answer is typeset then, and the page says its math is done only when both are.
  typesetting.then(function (render) {
    return window.KitTypeset.typeset(document.querySelector(".plan"), render).then(function () {
      return checked.then(function () {}, function (error) { console.error(error); });
    }).then(function () { return window.KitTypeset.typeset($("kit-plan-answer"), render); });
  }).then(function () { root.dataset.kitTypeset = "done"; }, function () {
    root.dataset.kitTypeset = "unavailable";
    // The plan says that its math is not drawn, in place of looking finished.
    var NO_MATH = {
      en: "The math on this page could not be drawn: the page draws it with a typesetter it loads from the internet, and could not reach it. Until it can, math shows as code, such as \\frac{1}{2}. Connect to the internet and open the page again before you print.",
      es: "No se pudieron dibujar las matemáticas de esta página: la página las dibuja con un programa que carga de internet, y no pudo alcanzarlo. Mientras tanto se ven como código, por ejemplo \\frac{1}{2}. Conéctese a internet y abra la página otra vez antes de imprimir."
    };
    var plan = document.querySelector(".plan");
    if (plan && document.querySelector(".plan .tex:not(.done), #kit-plan-answer .tex:not(.done)") && !plan.querySelector(".kit-no-math")) {
      plan.insertAdjacentHTML("afterbegin", '<p class="status bad kit-no-math">' + data.langs.map(function (l) {
        return '<span lang="' + l + '">' + esc(NO_MATH[l] || NO_MATH.en) + "</span>";
      }).join("") + "</p>");
    }
  });
})();

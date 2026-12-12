// The lesson-plan page: the language buttons, the quick check's answer worked out by code, and the math typeset.
// The plan itself is already HTML (src/lesson_plan.py writes it); its quick check is in the kit-plan script element.
// When everything is done, <html> carries data-kit-checks ("ok", "look", "failed", or "unchecked" where the viewer
// lets a page run nothing) and data-kit-typeset ("done", or "unavailable" where the typesetter could not be loaded).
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

  function say(key) {
    return data.langs.map(function (l) { return '<span lang="' + l + '">' + window.KitPages.esc(data.words[l][key]) + "</span>"; }).join("");
  }

  // A quick check with given numbers or a picture is written again as a pack's page writes a problem: its numbers
  // in their places, math and all, and the picture beside it.
  var asked = data.problem[0];
  if (asked && (asked.given || asked.figure) && $("kit-plan-quick")) {
    try {
      var quick = window.KitPages.planQuick(asked, data.langs);
      $("kit-plan-quick").innerHTML = quick.html;
      var style = document.createElement("style");
      style.textContent = quick.css;
      document.head.appendChild(style);
    } catch (error) { console.error(error); }
  }

  // Optional visual teaching figures ([[visual]] with figure = { ... }) and quick-check thumbnails in visual layouts.
  var visualCssAdded = false;
  function mountVisual(slot, fig) {
    if (!slot || !fig || !window.KitPages.planVisual) { return; }
    try {
      var built = window.KitPages.planVisual(fig, data.langs);
      slot.innerHTML = built.html;
      if (!visualCssAdded && built.css) {
        var st = document.createElement("style");
        st.textContent = built.css;
        document.head.appendChild(st);
        visualCssAdded = true;
      }
    } catch (error) { console.error(error); }
  }
  if (Array.isArray(data.visuals)) {
    data.visuals.forEach(function (fig, idx) {
      if (!fig) { return; }
      document.querySelectorAll('[data-kit-visual="' + idx + '"]').forEach(function (slot) { mountVisual(slot, fig); });
    });
  }
  if (asked && asked.figure) {
    document.querySelectorAll("[data-kit-quick-thumb]").forEach(function (slot) { mountVisual(slot, asked.figure); });
  }

  var typesetting = window.KitTypeset.load();
  var checked = window.KitChecks.run(data, $("kit-core").textContent, ($("kit-interpreter") || {}).textContent).then(function (outcome) {
    var result = outcome.results[0], problem = data.problem[0];
    root.dataset.kitCheckedWith = outcome.how;
    // The rest of the plan's words: LaTeX that will not print, and an equation of numbers that does not hold.
    var lines = outcome.results.slice(1), unprinted = [], looked = [];
    lines.forEach(function (r) { unprinted = unprinted.concat(r.notes || []); looked = looked.concat(r.doubts || []); });
    var more = (unprinted.length ? ' <small class="bad">' + window.KitPages.esc(unprinted.join(" ")) + "</small>" : "") +
      (looked.length ? ' <small class="look">Look again: ' + window.KitPages.esc(looked.join(" ")) + "</small>" : "");
    if (result && result.ok) {
      // The answer is printed as a key prints it, so one that is math is typeset: 2√3, and not its LaTeX.
      $("kit-plan-answer-value").innerHTML = window.KitPages.answerValue(problem, lang === "both" ? data.langs[0] : lang);
      $("kit-plan-answer").hidden = false;
      // A doubt is shown beside the answer, as on a pack's page: the answer matched, and a person looks again.
      var doubts = result.doubts || [];
      $("kit-plan-status").innerHTML = say("confirmed") + (doubts.length ? ' <small class="look">Look again: ' + window.KitPages.esc(doubts.join(" ")) + "</small>" : "") + more;
      root.dataset.kitChecks = unprinted.length ? "failed" : doubts.length || looked.length ? "look" : "ok";
    } else if (outcome.how === "error") {
      // Nothing here could run the check: the answer is not wrong, it is unchecked.
      $("kit-plan-status").innerHTML = window.KitPages.esc(result ? result.notes.join(" ") : "The answer could not be checked in this viewer.");
      $("kit-plan-status").classList.add("bad");
      root.dataset.kitChecks = "unchecked";
    } else {
      $("kit-plan-status").innerHTML = say("notOk") + (result ? " <small>" + window.KitPages.esc(result.notes.join(" ")) + "</small>" : "") + more;
      $("kit-plan-status").classList.add("bad");
      root.dataset.kitChecks = "failed";
    }
  });

  // The answer is put on the page once it is confirmed, which may be after the plan's math is typeset: so the
  // answer is typeset then, and the page says its math is done only when both are.
  typesetting.then(function (render) {
    return window.KitPages.typeset(document.querySelector(".plan"), render).then(function () {
      return checked.then(function () {}, function (error) { console.error(error); });
    }).then(function () { return window.KitPages.typeset($("kit-plan-answer"), render); });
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
        return '<span lang="' + l + '">' + window.KitPages.esc(NO_MATH[l] || NO_MATH.en) + "</span>";
      }).join("") + "</p>");
    }
  });
})();

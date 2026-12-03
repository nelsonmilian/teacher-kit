// The lesson-plan page: the language buttons, the quick check's answer worked out by code, and the math typeset.
// The plan itself is already HTML (src/lesson_plan.py writes it); its quick check is in the kit-plan script element.
// When everything is done, <html> carries data-kit-checks ("ok" or "failed") and data-kit-typeset ("done").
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

  window.KitChecks.run(data, $("kit-core").textContent).then(function (outcome) {
    var result = outcome.results[0], problem = data.problem[0];
    root.dataset.kitCheckedWith = outcome.how;
    if (result && result.ok) {
      var value = window.KitCore.parseAnswer(problem.answer);
      $("kit-plan-answer-value").textContent = window.KitCore.show(value, problem.show_as);
      $("kit-plan-answer").hidden = false;
      $("kit-plan-status").innerHTML = say("confirmed");
      root.dataset.kitChecks = "ok";
    } else {
      $("kit-plan-status").innerHTML = say("notOk") + (result ? " <small>" + window.KitPages.esc(result.notes.join(" ")) + "</small>" : "");
      $("kit-plan-status").classList.add("bad");
      root.dataset.kitChecks = "failed";
    }
  });

  window.KitTypeset.load().then(function (render) {
    return window.KitPages.typeset(document.querySelector(".plan"), render);
  }).then(function () { root.dataset.kitTypeset = "done"; }, function () { root.dataset.kitTypeset = "unavailable"; });
})();

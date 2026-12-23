// Answering on screen, as the page runs it: what a student types in the box under a problem (web/onscreen_draw.js
// drew it when the page was built) is graded offline by the Rust/WASM grader (web/grader.js + embedded
// web/wasm/math_grader.wasm) against the answer the build confirmed, and the page says right or not yet, with the
// problem's next hint after each try that is not. It is tier 2 of docs/architecture-tiers.md: optional, off by default,
// and offered to no one. src/build_page.py embeds this file, the grader WASM/adapter and kit-pack only with --on-screen.
(function () {
  "use strict";

  var PART_LETTERS = "abcdefghijklmnopqrstuvwxyz";

  function inLanguage(problem, lang) {
    if (!problem || typeof problem !== "object") { return problem; }
    var out = Object.assign({}, problem);
    if (out.answer && typeof out.answer === "object" && !Array.isArray(out.answer)) {
      out.answer = out.answer[lang] !== undefined ? out.answer[lang] : out.answer.en;
      out.language = out.answer === problem.answer[lang] ? lang : "en";
    }
    if (out.choices && typeof out.choices === "object" && !Array.isArray(out.choices)) {
      out.choices = out.choices[lang] !== undefined ? out.choices[lang] : out.choices.en;
    }
    return out;
  }

  function mergeLetters(outer, inner) {
    var out = {};
    [outer, inner].forEach(function (one) {
      if (one && typeof one === "object") {
        Object.keys(one).forEach(function (name) { out[name] = one[name]; });
      }
    });
    return out;
  }

  function partOf(problem, index) {
    var list = problem && Array.isArray(problem.part) ? problem.part : [];
    var part = list[index];
    if (!part) { return problem; }
    var out = Object.assign({}, problem, part, { id: problem.id + "." + PART_LETTERS.charAt(index) });
    if (problem.letters && part.letters) { out.letters = mergeLetters(problem.letters, part.letters); }
    delete out.part;
    return out;
  }

  // app: the page's data (page, langs) and its own helpers (ui, first, esc, typesetIn). What comes back names the
  // boxes of a worksheet the page has just put in place.
  window.KitOnScreen = function (app) {
    var Grader = window.KitGrader, page = app.page, langs = app.langs, ui = app.ui, first = app.first, esc = app.esc, typesetIn = app.typesetIn;
    var $ = function (id) { return document.getElementById(id); };
    var pack = $("kit-pack") ? JSON.parse($("kit-pack").textContent) : {};
    var saved = {};
    var EXTRA_FIELDS = ["model", "meaning", "at", "direction", "dot"];

    function answerControl(typed) {
      return typed.querySelector(".typed-answer") || typed.querySelector("input");
    }

    function switchNotice(lang) {
      var name = (page.names && page.names[lang]) || lang;
      return ui("writtenIn").replace(/\{\}/g, name);
    }

    function textInputs(typed) {
      return Array.prototype.slice.call(typed.querySelectorAll("input"));
    }

    function inputKey(el) {
      return el.classList.contains("typed-model") ? "model" : el.classList.contains("typed-at") ? "at" : "answer";
    }

    function foreignInputLang(typed) {
      var list = textInputs(typed);
      for (var i = 0; i < list.length; i += 1) {
        var el = list[i], src = el.dataset.enteredLang;
        if (String(el.value || "").trim() && src && src !== first() && el.value === el.dataset.enteredSnapshot) {
          return src;
        }
      }
      return "";
    }

    function renderHints(typed, problemId, count) {
      var shown = typed.querySelector(".hints-shown");
      if (!shown) { return; }
      var hints = (page.hints[first()] || {})[problemId] || [];
      shown.innerHTML = count > 0 ? hints.slice(0, Math.min(count, hints.length)).map(function (hint, n) {
        return "<p><b>" + esc(ui("hint")) + " " + (n + 1) + ".</b> " + hint + "</p>";
      }).join("") : "";
      if (count > 0) { typesetIn(shown); }
    }

    function renderFormatBar(box) {
      var existing = box.querySelector(".kit-number-format");
      if (existing) { existing.remove(); }
      if (!page.formats || page.formats.length !== 2) { return; }
      var active = first(), interactive = app.mode && app.mode() === "both";
      var bar = document.createElement("div");
      if (interactive) {
        bar.className = "kit-number-format";
        bar.setAttribute("role", "group");
        bar.setAttribute("aria-label", ui("numberFormat"));
        bar.dataset.activeFormat = active;
        bar.innerHTML = '<span class="kit-nf-label">' + esc(ui("numberFormat")) + ":</span>" +
          page.formats.map(function (fmt) {
            return '<button type="button" data-number-lang="' + esc(fmt.lang) + '" aria-pressed="' + (fmt.lang === active) + '">' +
              esc(fmt.name + " (" + fmt.sample + ")") + "</button>";
          }).join("");
      } else {
        var cur = page.formats.find(function (fmt) { return fmt.lang === active; }) || page.formats[0];
        bar.className = "kit-number-format kit-number-format-note";
        bar.dataset.activeFormat = cur.lang;
        bar.innerHTML = '<span class="kit-nf-label">' + esc(ui("numberFormat")) + ":</span> " +
          esc(cur.name + " (" + cur.sample + ")");
      }
      var sheet = box.querySelector(".kit-sheet");
      if (sheet) { box.insertBefore(bar, sheet); } else { box.insertBefore(bar, box.firstChild); }
    }

    function capture(box) {
      Array.prototype.forEach.call(box.querySelectorAll(".on-screen"), function (typed) {
        var id = typed.dataset.item;
        if (!id) { return; }
        var ans = answerControl(typed), fields = {}, inputLangs = {}, inputSnapshots = {}, det = typed.querySelector("details");
        EXTRA_FIELDS.forEach(function (name) {
          var control = typed.querySelector(".typed-" + name);
          if (control) { fields[name] = control.value; }
        });
        textInputs(typed).forEach(function (el) {
          if (String(el.value || "").trim() && el.dataset.enteredLang) {
            var k = inputKey(el);
            inputLangs[k] = el.dataset.enteredLang;
            inputSnapshots[k] = el.dataset.enteredSnapshot !== undefined ? el.dataset.enteredSnapshot : el.value;
          }
        });
        var prev = saved[id], hold = typed.dataset.foreign === "yes" && prev;
        saved[id] = {
          answer: ans ? ans.value : "",
          fields: fields,
          inputLangs: inputLangs,
          inputSnapshots: inputSnapshots,
          tries: Number(typed.dataset.tries || 0),
          earnedHints: typed.querySelectorAll(".hints-shown p").length,
          right: hold ? prev.right : (typed.dataset.right || ""),
          said: hold ? prev.said : ((typed.querySelector(".said") || {}).textContent || ""),
          gradedLang: hold ? prev.gradedLang : (typed.dataset.gradedLang || ""),
          methodShown: hold ? prev.methodShown : !!(det && !det.hidden),
          methodOpen: hold ? prev.methodOpen : !!(det && det.open)
        };
      });
    }

    function restore(box) {
      var active = first();
      Array.prototype.forEach.call(box.querySelectorAll(".on-screen"), function (typed) {
        var id = typed.dataset.item, entry = id && saved[id];
        if (!entry) { return; }
        var ans = answerControl(typed);
        if (ans) { ans.value = entry.answer; }
        EXTRA_FIELDS.forEach(function (name) {
          var control = typed.querySelector(".typed-" + name);
          if (control && entry.fields[name] !== undefined) { control.value = entry.fields[name]; }
        });
        typed.dataset.tries = String(entry.tries || 0);
        textInputs(typed).forEach(function (el) {
          var k = inputKey(el), src = (entry.inputLangs || {})[k];
          if (src) {
            el.dataset.enteredLang = src;
            el.dataset.enteredSnapshot = (entry.inputSnapshots || {})[k] !== undefined ? entry.inputSnapshots[k] : el.value;
          } else {
            delete el.dataset.enteredLang;
            delete el.dataset.enteredSnapshot;
          }
        });
        var det = typed.querySelector("details"), said = typed.querySelector(".said");
        var foreign = foreignInputLang(typed);
        var sameLocale = !foreign && !!entry.gradedLang && entry.gradedLang === active;
        if (foreign) {
          typed.dataset.foreign = "yes";
          delete typed.dataset.right;
          delete typed.dataset.gradedLang;
          if (said) { said.textContent = switchNotice(foreign); }
          if (det) { det.hidden = true; det.open = false; }
        } else if (sameLocale && entry.right) {
          delete typed.dataset.foreign;
          typed.dataset.right = entry.right;
          typed.dataset.gradedLang = entry.gradedLang;
          if (said) { said.textContent = entry.said; }
          if (det) { det.hidden = !entry.methodShown; det.open = entry.methodShown && entry.methodOpen; }
        } else {
          delete typed.dataset.foreign;
          delete typed.dataset.right;
          delete typed.dataset.gradedLang;
          if (said) { said.textContent = ""; }
          if (det) { det.hidden = true; det.open = false; }
        }
        var keepHints = !(sameLocale && entry.right === "yes") && entry.earnedHints > 0;
        renderHints(typed, id.split(".")[0], keepHints ? entry.earnedHints : 0);
        if (typed.querySelector(".typed-at")) { previewRay(typed); }
      });
    }

    // The boxes to answer on screen, named in the page's language: each one says which problem it answers.
    function labelTyped(box) {
      var items = (pack.problem || []).map(function (p) { return p.id; });
      Array.prototype.forEach.call(box.querySelectorAll(".on-screen"), function (typed) {
        var id = typed.dataset.item, at = items.indexOf(id.split(".")[0]) + 1, letter = id.split(".")[1];
        if (typed.classList.contains("linear-response")) {
          typed.querySelectorAll("[data-ui]").forEach(function (node) { node.textContent = ui(node.dataset.ui); });
          typed.setAttribute("role", "group");
          typed.setAttribute("aria-label", ui("typedLabel") + " " + at);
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
    // point. The Rust grader compares the written endpoint as an exact rational.
    function previewRay(typed) {
      var svg = typed.closest(".body").querySelector("svg.figure-line");
      if (!svg || !Grader) { return; }
      var old = svg.querySelector(".student-ray");
      if (old) { old.remove(); }
      var direction = entered(typed, "direction"), dot = entered(typed, "dot");
      if (!direction || !dot) { return; }
      var item = (pack.problem || []).find(function (p) { return p.id === typed.dataset.item; });
      if (!item || !item.figure || !item.figure.line) { return; }
      var line = item.figure.line, ticks = svg.querySelectorAll(".tick"), at;
      var run = function () {
        if (!Grader.ready) { return; }
        var atCtrl = typed.querySelector(".typed-at");
        var read = Grader.readEndpoint(entered(typed, "at"), { numbers: pack.numbers, language: (atCtrl && atCtrl.dataset.enteredLang) || first() });
        if (!read || typeof read.value !== "number") { return; }
        at = read.value;
        if (!(at >= line[0] && at <= line[1]) || !ticks.length) { return; }
        var start = Number(ticks[0].getAttribute("x1")), end = Number(ticks[ticks.length - 1].getAttribute("x1"));
        var x = start + (end - start) * (at - line[0]) / (line[1] - line[0]);
        var left = direction === "left", edge = left ? start - 18 : end + 18, tip = left ? edge - 9 : edge + 9;
        var existing = svg.querySelector(".student-ray");
        if (existing) { existing.remove(); }
        var g = document.createElementNS("http://www.w3.org/2000/svg", "g");
        g.setAttribute("class", "student-ray");
        function draw(name, attrs) {
          var node = document.createElementNS(g.namespaceURI, name);
          Object.keys(attrs).forEach(function (key) { node.setAttribute(key, attrs[key]); });
          g.appendChild(node);
        }
        draw("line", { class: "heavy", x1: x, x2: edge, y1: 0, y2: 0 });
        draw("polygon", { class: "arrow heavy-head", points: tip + ",0 " + edge + ",-5 " + edge + ",5" });
        draw("circle", { class: dot === "open" ? "end open" : "end", cx: x, cy: 0, r: 5.5 });
        svg.appendChild(g);
      };
      if (Grader.ready) { run(); } else if (Grader.readyPromise) { Grader.readyPromise.then(run); }
    }

    function clearVerdict(typed) {
      var id = typed.dataset.item;
      if (id && saved[id]) {
        saved[id].right = "";
        saved[id].gradedLang = "";
        saved[id].said = "";
        saved[id].methodShown = false;
        saved[id].methodOpen = false;
      }
      delete typed.dataset.foreign;
      delete typed.dataset.right;
      delete typed.dataset.gradedLang;
      var said = typed.querySelector(".said");
      var foreign = foreignInputLang(typed);
      if (said) { said.textContent = foreign ? switchNotice(foreign) : ""; }
      var method = typed.querySelector("details");
      if (method) { method.hidden = true; method.open = false; }
      if (typed.querySelector(".typed-at")) { previewRay(typed); }
    }

    function applyGrade(typed, problem, item, result) {
      if (!Grader || !Grader.ready) {
        typed.querySelector(".said").textContent = ui("cannotCheck");
        return;
      }
      var answer = answerControl(typed);
      if (!answer || !String(answer.value || "").trim()) {
        delete typed.dataset.right;
        delete typed.dataset.gradedLang;
        var emptyMethod = typed.querySelector("details");
        if (emptyMethod) { emptyMethod.hidden = true; emptyMethod.open = false; }
        var emptySaid = typed.querySelector(".said");
        if (emptySaid) { emptySaid.textContent = ui("enterAnswer"); }
        return;
      }
      var srcLang = foreignInputLang(typed);
      if (srcLang) {
        typed.dataset.foreign = "yes";
        delete typed.dataset.right;
        delete typed.dataset.gradedLang;
        var foreignMethod = typed.querySelector("details");
        if (foreignMethod) { foreignMethod.hidden = true; foreignMethod.open = false; }
        var foreignSaid = typed.querySelector(".said");
        if (foreignSaid) { foreignSaid.textContent = switchNotice(srcLang); }
        return;
      }
      delete typed.dataset.foreign;
      textInputs(typed).forEach(function (el) {
        if (String(el.value || "").trim()) {
          el.dataset.enteredLang = first();
          el.dataset.enteredSnapshot = el.value;
        } else {
          delete el.dataset.enteredLang;
          delete el.dataset.enteredSnapshot;
        }
      });
      var grade = Grader.gradeTyped(inLanguage(item, first()), answer.value, {
        model: entered(typed, "model"),
        meaning: entered(typed, "meaning"),
        shade: [entered(typed, "at"), entered(typed, "direction"), entered(typed, "dot")],
        numbers: pack.numbers,
        language: first(),
        sourceLanguage: (pack.langs || langs)[0],
        result: result,
        letters: pack.letters
      });
      if (grade === null) {
        typed.querySelector(".said").textContent = ui("cannotCheck");
        return;
      }
      var right = grade === "right", needsForm = grade && grade !== "notYet" && !right;
      var tries = Number(typed.dataset.tries || 0) + (right || needsForm ? 0 : 1);
      typed.dataset.tries = String(tries);
      typed.dataset.right = right ? "yes" : "no";
      typed.dataset.gradedLang = first();
      var method = typed.querySelector("details");
      if (method) { method.hidden = !right; }
      typed.querySelector(".said").textContent = ui(grade || "notYet").replace("{}", (item.response || result.response || {}).denominator);
      renderHints(typed, problem.id, right || needsForm ? 0 : tries);
    }

    // A student's answer, typed on screen: right, or not yet, with the problem's next hint after each try that is not.
    // Graded offline by the Rust/WASM grader; fails closed with cannotCheck if unavailable.
    function answerTyped(typed) {
      var id = typed.dataset.item, parts = id.split("."), problem = (pack.problem || []).filter(function (p) { return p.id === parts[0]; })[0];
      if (!problem) { return; }
      var item = parts[1] ? partOf(problem, PART_LETTERS.indexOf(parts[1])) : problem;
      var result = (page.results || []).find(function (r) { return r.id === id; });
      if (!result || !result.ok || !Grader) {
        typed.querySelector(".said").textContent = ui("cannotCheck");
        return;
      }
      if (Grader.ready || Grader.error) {
        applyGrade(typed, problem, item, result);
      } else if (Grader.readyPromise) {
        Grader.readyPromise.then(function () { applyGrade(typed, problem, item, result); });
      } else {
        typed.querySelector(".said").textContent = ui("cannotCheck");
      }
    }

    document.addEventListener("input", function (event) {
      var typed = event.target.closest && event.target.closest(".on-screen");
      if (typed) {
        if (event.target.tagName === "INPUT") {
          if (String(event.target.value || "").trim()) {
            event.target.dataset.enteredLang = first();
            event.target.dataset.enteredSnapshot = event.target.value;
          } else {
            delete event.target.dataset.enteredLang;
            delete event.target.dataset.enteredSnapshot;
          }
        }
        clearVerdict(typed);
      }
    });
    document.addEventListener("change", function (event) {
      var typed = event.target.tagName === "SELECT" && event.target.closest && event.target.closest(".on-screen");
      if (typed) { clearVerdict(typed); }
    });
    document.addEventListener("keydown", function (event) {
      var typed = event.key === "Enter" && event.target.tagName === "INPUT" && event.target.closest && event.target.closest(".on-screen");
      if (typed) { event.preventDefault(); answerTyped(typed); }
    });
    document.addEventListener("click", function (event) {
      var fmt = event.target.closest(".kit-number-format button[data-number-lang]");
      if (fmt && app.setNumberLang) { app.setNumberLang(fmt.dataset.numberLang); return; }
      var typed = event.target.closest(".on-screen .check-typed");
      if (typed) { answerTyped(typed.closest(".on-screen")); }
    });

    function drawn(box) {
      renderFormatBar(box);
      labelTyped(box);
      restore(box);
    }
    function formatChanged(box) {
      capture(box);
      renderFormatBar(box);
      labelTyped(box);
      restore(box);
    }

    return { drawn: drawn, capture: capture, formatChanged: formatChanged };
  };
})();

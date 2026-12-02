// Standards Map: a card for every standard, grouped by grade. A card opens a panel with its benchmarks,
// the mistakes students commonly make on each, and a request for the Math Challenge Kit.
(function () {
  "use strict";

  var D = JSON.parse(document.getElementById("map-data").textContent);
  var $ = function (id) { return document.getElementById(id); };
  var STRAND_VAR = { NSO: "--nso", FR: "--fr", AR: "--ar", F: "--f", M: "--m", GR: "--gr", T: "--t", DP: "--dp", FL: "--fl", LT: "--lt", C: "--c" };
  var LANGS = { en: "English", es: "Spanish", both: "English and Spanish side by side" };
  var state = { grade: "all", strand: "all", query: "", open: null, theme: "", lang: "both" };
  var lastFocus = null;

  function esc(text) { return String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  function strandColor(code) { return "var(" + (STRAND_VAR[code] || "--focus") + ")"; }
  function gradeOf(standard) { return Number(standard.split(".")[1]); }
  function strandOf(standard) { return standard.split(".")[2]; }
  // High school benchmarks are coded MA.912: one band for grades 9 to 12.
  function gradeName(g) { return Number(g) === 912 ? "High school, grades 9 to 12" : "Grade " + g; }
  function contentName(g) { return Number(g) === 912 ? "high school" : "grade " + g; }
  function benchmarksOf(standard) { return D.benchmarks.filter(function (b) { return b.standard === standard; }); }
  function ideasOf(benchmark) {
    return benchmark.topics.reduce(function (n, id) { return n + (D.topics[id] ? D.topics[id].mistakes.length : 0); }, 0);
  }
  // Hash names may only use letters, digits and hyphens, so MA.6.AR.3 is written MA-6-AR-3.
  function toHash(standard) { return standard.replace(/\./g, "-"); }
  function fromHash(hash) { return hash.replace(/^#/, "").replace(/-/g, "."); }
  function cite(page, words) {
    return '<a class="cite" href="' + esc(D.source.pdf) + "#page=" + page + '" target="_blank" rel="noopener">' +
      esc(words || "Official text") + ", p. " + page + "</a>";
  }

  function matches(standard) {
    var q = state.query.trim().toLowerCase();
    if (!q) { return true; }
    var parts = [standard, D.standards[standard], (D.details[standard] || {}).description || ""];
    benchmarksOf(standard).forEach(function (b) {
      parts.push(b.code, b.summary);
      b.topics.forEach(function (id) { var t = D.topics[id]; if (t) { parts.push(t.name); t.mistakes.forEach(function (m) { parts.push(m.pattern); }); } });
    });
    var text = parts.join(" ").toLowerCase();
    return q.split(/\s+/).every(function (word) { return text.indexOf(word) >= 0; });
  }

  function chips(id, options, current, attr) {
    $(id).innerHTML = options.map(function (o) {
      var style = o[2] ? ' style="--strand:' + o[2] + '"' : "";
      return '<button type="button" data-' + attr + '="' + o[0] + '" aria-pressed="' + (current === o[0]) + '"' + style + ">" + esc(o[1]) + "</button>";
    }).join("");
  }
  function drawFilters() {
    chips("map-grades", [["all", "All grades"]].concat(D.grades.map(function (g) { return [String(g), Number(g) === 912 ? "High school" : "Grade " + g]; })), state.grade, "grade");
    chips("map-strands", [["all", "All strands"]].concat(Object.keys(D.strands).map(function (s) { return [s, D.strands[s], strandColor(s)]; })), state.strand, "strand");
  }

  function card(standard) {
    var benchmarks = benchmarksOf(standard), ideas = benchmarks.reduce(function (n, b) { return n + ideasOf(b); }, 0);
    var detail = D.details[standard] || {}, strand = strandOf(standard);
    return '<article class="card" style="--strand:' + strandColor(strand) + '">' +
      '<button type="button" class="card-open" data-std="' + standard + '" aria-haspopup="dialog">' +
      '<span class="card-code">' + standard.replace("MA.", "") + " · " + esc(D.strands[strand]) + "</span>" +
      '<span class="card-title">' + esc(D.standards[standard]) + "</span>" +
      '<span class="card-text">' + esc(detail.description || "") + "</span>" +
      '<span class="card-meta">' + benchmarks.length + " benchmark" + (benchmarks.length === 1 ? "" : "s") + " · " +
      (ideas ? ideas + " lesson idea" + (ideas === 1 ? "" : "s") : "describe your own gap") + "</span></button>" +
      (detail.page ? '<p class="card-cite">' + cite(detail.page) + "</p>" : "") + "</article>";
  }

  function drawCards() {
    var grades = state.grade === "all" ? D.grades : [Number(state.grade)], parts = [], shown = 0;
    grades.forEach(function (g) {
      var standards = Object.keys(D.standards).filter(function (s) {
        return gradeOf(s) === g && (state.strand === "all" || strandOf(s) === state.strand) && matches(s);
      });
      if (!standards.length) { return; }
      shown += standards.length;
      parts.push('<section class="grade"><h2>' + gradeName(g) + " <span>" + standards.length + " standard" + (standards.length === 1 ? "" : "s") +
        '</span></h2><div class="cards">' + standards.map(card).join("") + "</div></section>");
    });
    $("map-cards").innerHTML = parts.join("") || '<p class="empty">Nothing matches. Try fewer words, or all grades and strands.</p>';
    document.documentElement.dataset.mapStandards = String(shown);
  }

  function request(benchmark, gap) {
    var love = state.theme.trim().replace(/[.\s]+$/, "");
    var theme = love ? " Theme: " + love + ". Set the problems in that world and make the pages look like it." : "";
    return "Make a lesson pack for " + contentName(benchmark.grade) + " content, Florida benchmark " + benchmark.code + ": " +
      benchmark.summary + " The gap: " + (gap || "[describe what your student does]") + "." + theme + " Language: " + LANGS[state.lang] + ".";
  }

  function drawPanel() {
    var s = state.open, panel = $("map-panel"), body = $("map-detail");
    if (!s || !D.standards[s]) {
      panel.hidden = true; $("map-backdrop").hidden = true; document.body.classList.remove("panel-open");
      return;
    }
    var detail = D.details[s] || {};
    panel.style.setProperty("--strand", strandColor(strandOf(s)));
    var parts = ['<header class="panel-head"><p class="code">' + s + " · " + gradeName(gradeOf(s)) + " · " + esc(D.strands[strandOf(s)]) + "</p>" +
      '<h2 id="map-panel-title">' + esc(D.standards[s]) + "</h2>" + (detail.description ? "<p>" + esc(detail.description) + "</p>" : "") +
      (detail.page ? "<p>" + cite(detail.page, "Read the official standard") + "</p>" : "") + "</header>" +
      '<div class="ask"><label class="love">What does your student love? <input id="map-theme" type="text" maxlength="60" ' +
      'placeholder="optional: dinosaurs, baking, basketball, music" value="' + esc(state.theme) + '"></label>' +
      '<div class="seg" role="group" aria-label="Language">' + ["en", "es", "both"].map(function (k) {
        return '<button type="button" data-lang="' + k + '" aria-pressed="' + (state.lang === k) + '">' + { en: "English", es: "Spanish", both: "Both" }[k] + "</button>";
      }).join("") + "</div></div>"];
    benchmarksOf(s).forEach(function (b) {
      var ideas = [];
      b.topics.forEach(function (id) {
        var t = D.topics[id];
        if (!t) { return; }
        t.mistakes.forEach(function (m, i) {
          ideas.push('<li class="idea"><span class="topic">' + esc(t.name) + "</span><p>" + esc(m.pattern) + "</p>" +
            (m.shows_as ? '<p class="shows">Shows up as: ' + esc(m.shows_as) + "</p>" : "") +
            '<button type="button" class="copy" data-copy="' + b.code + "|" + id + "|" + i + '">Copy request for this gap</button></li>');
        });
      });
      parts.push('<section class="bench"><div class="bench-head"><b>' + b.code + "</b>" + (b.page ? cite(b.page) : "") + "</div>" +
        '<p class="bench-text">' + esc(b.summary) + "</p>" +
        (ideas.length ? '<ul class="ideas">' + ideas.join("") + "</ul>"
                      : '<p class="none">No common mistakes are listed for this benchmark. Describe the gap you see in your own words.</p>') +
        '<button type="button" class="copy plain" data-copy="' + b.code + '||">Copy a request with your own gap</button></section>');
    });
    body.innerHTML = parts.join("");
    panel.hidden = false; $("map-backdrop").hidden = false;
    document.body.classList.add("panel-open");
  }

  function drawFoot() {
    var mapped = D.benchmarks.filter(function (b) { return b.topics.length; }).length;
    $("map-foot").innerHTML = "<p>" + D.benchmarks.length + " benchmarks in " + Object.keys(D.standards).length + " standards. " +
      "Codes and page numbers point to the Florida Department of Education's <a href=\"" + esc(D.source.pdf) + "\" target=\"_blank\" rel=\"noopener\">" +
      "B.E.S.T. Standards for Mathematics</a>. The descriptions on this page are this project's own short wording; the official " +
      "text is the standard. Lesson ideas come from <a href=\"https://github.com/withmarbleapp/os-taxonomy\" target=\"_blank\" rel=\"noopener\">" +
      "Marble's os-taxonomy</a> (CC BY-SA 4.0), matched to " + mapped + " of the benchmarks. They were written by AI models and are " +
      "suggestions, not findings about any student.</p>";
  }

  function copy(text, button) {
    function fallback() {
      var area = document.createElement("textarea");
      area.className = "copied-text"; area.value = text; area.readOnly = true;
      button.insertAdjacentElement("afterend", area);
      area.focus(); area.select();
      button.textContent = "Select the text below and copy it";
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        var before = button.textContent; button.textContent = "Copied. Paste it to Claude";
        setTimeout(function () { button.textContent = before; }, 2200);
      }, fallback);
    } else { fallback(); }
  }

  function open(standard) {
    lastFocus = document.activeElement;
    state.open = standard; drawPanel();
    $("map-close").focus();
    try { history.replaceState(null, "", "#" + toHash(standard)); } catch (e) { /* not allowed here */ }
  }
  function close() {
    state.open = null; drawPanel();
    try { history.replaceState(null, "", location.pathname + location.search); } catch (e) { /* not allowed here */ }
    if (lastFocus && lastFocus.focus) { lastFocus.focus(); }
  }

  document.addEventListener("click", function (event) {
    if (event.target.id === "map-backdrop") { close(); return; }
    var t = event.target.closest("button");
    if (!t) { return; }
    if (t.id === "map-close") { close(); return; }
    if (t.dataset.grade) { state.grade = t.dataset.grade; drawFilters(); drawCards(); return; }
    if (t.dataset.strand) { state.strand = t.dataset.strand; drawFilters(); drawCards(); return; }
    if (t.dataset.std) { open(t.dataset.std); return; }
    if (t.dataset.lang) { state.lang = t.dataset.lang; drawPanel(); return; }
    if (t.dataset.copy !== undefined) {
      var parts = t.dataset.copy.split("|"), b = D.benchmarks.find(function (x) { return x.code === parts[0]; });
      var gap = parts[1] ? D.topics[parts[1]].mistakes[Number(parts[2])].pattern.replace(/[.\s]+$/, "") : "";
      copy(request(b, gap), t);
    }
  });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && state.open) { close(); } });
  $("map-search").addEventListener("input", function (e) { state.query = e.target.value; drawCards(); });
  document.addEventListener("input", function (e) { if (e.target.id === "map-theme") { state.theme = e.target.value; } });

  drawFilters(); drawCards(); drawFoot();
  var asked = fromHash(location.hash || "");
  if (D.standards[asked]) { state.open = asked; drawPanel(); }
  document.documentElement.dataset.map = "ready";
})();

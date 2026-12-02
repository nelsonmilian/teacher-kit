// Standards Map: draws the strand-by-grade grid, opens a standard, and writes requests for the Math Challenge Kit.
(function () {
  "use strict";

  var D = JSON.parse(document.getElementById("map-data").textContent);
  var $ = function (id) { return document.getElementById(id); };
  var STRAND_VAR = { NSO: "--nso", FR: "--fr", AR: "--ar", F: "--f", M: "--m", GR: "--gr", T: "--t", DP: "--dp", FL: "--fl", LT: "--lt", C: "--c" };
  // High school benchmarks are coded MA.912: one band for grades 9 to 12.
  function gradeName(g) { return Number(g) === 912 ? "Grades 9 to 12" : "Grade " + g; }
  function contentName(g) { return Number(g) === 912 ? "high school" : "grade " + g; }
  var LANGS = { en: "English", es: "Spanish", both: "English and Spanish side by side" };
  var state = { grade: "all", query: "", open: null, theme: "", lang: "both" };

  function esc(text) { return String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  function strandColor(code) { return "var(" + STRAND_VAR[code] + ")"; }
  function gradeOf(standard) { return Number(standard.split(".")[1]); }
  function strandOf(standard) { return standard.split(".")[2]; }
  function benchmarksOf(standard) { return D.benchmarks.filter(function (b) { return b.standard === standard; }); }
  // Hash names may only use letters, digits and hyphens, so MA.6.AR.3 is written MA-6-AR-3.
  function toHash(standard) { return standard.replace(/\./g, "-"); }
  function fromHash(hash) { return hash.replace(/^#/, "").replace(/-/g, "."); }

  function matches(benchmark) {
    var q = state.query.trim().toLowerCase();
    if (!q) { return true; }
    var text = [benchmark.code, benchmark.summary, D.standards[benchmark.standard]].concat(benchmark.topics.map(function (id) {
      var t = D.topics[id]; return t ? t.name + " " + t.mistakes.map(function (m) { return m.pattern; }).join(" ") : "";
    })).join(" ").toLowerCase();
    return q.split(/\s+/).every(function (word) { return text.indexOf(word) >= 0; });
  }

  function gradesShown() { return state.grade === "all" ? D.grades : [Number(state.grade)]; }

  function drawGrades() {
    var options = [["all", "All grades"]].concat(D.grades.map(function (g) { return [String(g), Number(g) === 912 ? "High school" : "Grade " + g]; }));
    $("map-grades").innerHTML = options.map(function (o) {
      return '<button type="button" data-grade="' + o[0] + '" aria-pressed="' + (state.grade === o[0]) + '">' + o[1] + "</button>";
    }).join("");
  }

  function drawMatrix() {
    var grades = gradesShown(), cells = [];
    $("map-matrix").style.setProperty("--cols", grades.length);
    cells.push('<div class="corner"></div>');
    grades.forEach(function (g) { cells.push('<div class="gh">' + gradeName(g) + "</div>"); });
    Object.keys(D.strands).forEach(function (strand) {
      var color = strandColor(strand);
      cells.push('<div class="sh" style="--strand:' + color + '">' + esc(D.strands[strand]) + "<small>" + strand + "</small></div>");
      grades.forEach(function (g) {
        var standards = Object.keys(D.standards).filter(function (s) { return gradeOf(s) === g && strandOf(s) === strand; });
        var buttons = standards.map(function (s) {
          var hit = benchmarksOf(s).some(matches);
          var count = benchmarksOf(s).length;
          return '<button type="button" class="std' + (hit ? "" : " dim") + '" style="--strand:' + color + '" data-std="' + s +
            '" aria-pressed="' + (state.open === s) + '"><b>' + s.replace("MA.", "") + "</b>" + esc(D.standards[s]) +
            ' <span class="count">· ' + count + " benchmark" + (count === 1 ? "" : "s") + "</span></button>";
        }).join("");
        cells.push('<div class="cell">' + (buttons || '<span class="empty">None at this grade</span>') + "</div>");
      });
    });
    $("map-matrix").innerHTML = cells.join("");
  }

  function request(benchmark, gap) {
    var love = state.theme.trim().replace(/[.\s]+$/, "");
    var theme = love ? " Theme: " + love + ". Set the problems in that world and make the pages look like it." : "";
    return "Make a lesson pack for " + contentName(benchmark.grade) + " content, Florida benchmark " + benchmark.code + ": " +
      benchmark.summary + " The gap: " + (gap || "[describe what your student does]") + "." + theme +
      " Language: " + LANGS[state.lang] + ".";
  }

  function choice(name, options, current) {
    return '<span class="seg" role="group" aria-label="' + name + '">' + Object.keys(options).map(function (key) {
      return '<button type="button" data-' + name + '="' + key + '" aria-pressed="' + (current === key) + '">' + esc(options[key]) + "</button>";
    }).join("") + "</span>";
  }

  function drawDetail() {
    var box = $("map-detail"), s = state.open;
    if (!s || !D.standards[s]) {
      box.style.removeProperty("--strand");
      box.innerHTML = '<p class="hint">Open a standard in the map to see its benchmarks and lesson ideas.</p>';
      return;
    }
    box.style.setProperty("--strand", strandColor(strandOf(s)));
    var parts = ['<div class="detail-head"><div><p class="code">' + s + " · " + gradeName(gradeOf(s)) + " · " + esc(D.strands[strandOf(s)]) +
      "</p><h2>" + esc(D.standards[s]) + '</h2></div><div class="ask"><label class="row love">What does your student love? ' +
      '<input id="map-theme" type="text" maxlength="60" placeholder="optional: dinosaurs, baking, basketball, music" value="' + esc(state.theme) + '"></label>' +
      '<div class="row">In: ' + choice("lang", { en: "English", es: "Spanish", both: "Both" }, state.lang) + "</div></div></div>"];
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
      parts.push('<section class="bench"><h3><b>' + b.code + "</b>" + esc(b.summary) + "</h3>" +
        (ideas.length ? '<ul class="ideas">' + ideas.join("") + "</ul>"
                      : '<p class="none">No common mistakes are listed for this benchmark yet. Describe the gap you see in your own words.</p>') +
        '<button type="button" class="copy plain" data-copy="' + b.code + '||">Copy a request for this benchmark, with your own gap</button></section>');
    });
    box.innerHTML = parts.join("");
  }

  function drawFoot() {
    var mapped = D.benchmarks.filter(function (b) { return b.topics.length; }).length;
    $("map-foot").innerHTML = "<p>" + D.benchmarks.length + " benchmarks in " + Object.keys(D.standards).length + " standards. " +
      "Benchmark codes are the Florida Department of Education's (<a href=\"" + esc(D.source.url) + "\">B.E.S.T. Standards for Mathematics</a>); " +
      "each one-line description is this project's own wording, so read the official document for the full benchmark. " +
      "Lesson ideas come from <a href=\"https://github.com/withmarbleapp/os-taxonomy\">Marble's os-taxonomy</a> (CC BY-SA 4.0), matched to " +
      mapped + " of the benchmarks. They were written by AI models and are suggestions, not findings about any student.</p>";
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
    state.open = standard;
    drawMatrix(); drawDetail();
    try { history.replaceState(null, "", "#" + toHash(standard)); } catch (e) { /* not allowed here */ }
  }

  document.addEventListener("click", function (event) {
    var t = event.target.closest("button");
    if (!t) { return; }
    if (t.dataset.grade) { state.grade = t.dataset.grade; drawGrades(); drawMatrix(); return; }
    if (t.dataset.std) { open(t.dataset.std); $("map-detail").scrollIntoView({ block: "start", behavior: "smooth" }); return; }
    if (t.dataset.lang) { state.lang = t.dataset.lang; drawDetail(); return; }
    if (t.dataset.copy !== undefined) {
      var parts = t.dataset.copy.split("|"), b = D.benchmarks.find(function (x) { return x.code === parts[0]; });
      var gap = parts[1] ? D.topics[parts[1]].mistakes[Number(parts[2])].pattern.replace(/[.\s]+$/, "") : "";
      copy(request(b, gap), t);
    }
  });
  $("map-search").addEventListener("input", function (e) { state.query = e.target.value; drawMatrix(); });
  // The theme box is redrawn with the detail panel, so its typing is caught on the document.
  document.addEventListener("input", function (e) { if (e.target.id === "map-theme") { state.theme = e.target.value; } });

  var asked = fromHash(location.hash || "");
  if (D.standards[asked]) { state.open = asked; }
  drawGrades(); drawMatrix(); drawDetail(); drawFoot();
  document.documentElement.dataset.map = "ready";
  document.documentElement.dataset.mapStandards = String(document.querySelectorAll(".std").length);
})();

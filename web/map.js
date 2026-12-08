// Standards Map: a card for every standard, grouped by grade. A card opens a panel with its benchmarks,
// the mistakes students commonly make on each, and a request for the Teacher Kit.
(function () {
  "use strict";

  var D = JSON.parse(document.getElementById("map-data").textContent);
  var $ = function (id) { return document.getElementById(id); };
  var STRAND_VAR = { NSO: "--nso", FR: "--fr", AR: "--ar", F: "--f", M: "--m", GR: "--gr", T: "--t", DP: "--dp", FL: "--fl", LT: "--lt", C: "--c" };
  var state = { grade: "all", strand: "all", query: "", open: null, theme: "", lang: "English", view: "cards", chosen: null };
  var lastFocus = null;

  function esc(text) { return String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  function strandColor(code) { return "var(" + (STRAND_VAR[code] || "--focus") + ")"; }
  // Florida codes kindergarten MA.K. The data numbers it 0, so it sorts ahead of grade 1.
  function gradeOf(standard) { var g = standard.split(".")[1]; return g === "K" ? 0 : Number(g); }
  function strandOf(standard) { return standard.split(".")[2]; }
  // High school benchmarks are coded MA.912: one band for grades 9 to 12.
  function gradeName(g) { return Number(g) === 912 ? "High school, grades 9 to 12" : Number(g) === 0 ? "Kindergarten" : "Grade " + g; }
  function chipName(g) { return Number(g) === 912 ? "High school" : gradeName(g); }
  function contentName(g) { return Number(g) === 912 ? "high school" : Number(g) === 0 ? "kindergarten" : "grade " + g; }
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

  /* ---------- how standards connect ---------- */

  // Links are [before, after], from Florida's vertical alignment. D.order gives each standard's column:
  // kindergarten and grades 1 to 8 one each, then high school in the order the links give.
  var BEFORE = {}, AFTER = {};
  (D.links || []).forEach(function (l) {
    (AFTER[l[0]] = AFTER[l[0]] || []).push(l);
    (BEFORE[l[1]] = BEFORE[l[1]] || []).push(l);
  });
  function rank(s) { var g = gradeOf(s); return g === 912 ? 9 : g; }
  function column(s) { return D.order[s]; }
  function shortCode(s) { return s.replace("MA.", ""); }
  function clip(text, n) { return text.length > n ? text.slice(0, n - 1).trim() + "…" : text; }
  var SOURCE_NOTE = "Links come from Florida's B.E.S.T. Instructional Guides, which list each benchmark's previous and next benchmarks. " +
    "Florida says the lists are not comprehensive.";

  // The standards one and two steps before and after this one.
  function neighbourhood(s) {
    var place = {}, cols = { "-2": [], "-1": [], "0": [s], "1": [], "2": [] };
    place[s] = 0;
    function add(list, at) { list.forEach(function (x) { if (!(x in place)) { place[x] = at; cols[at].push(x); } }); }
    add((BEFORE[s] || []).map(function (l) { return l[0]; }), -1);
    add((AFTER[s] || []).map(function (l) { return l[1]; }), 1);
    // A second step is drawn only beside a short first step: more arrows than that crowd the gap into a tangle.
    var back = [], on = [], ROOM = 4;
    if (cols["-1"].length <= ROOM) { cols["-1"].forEach(function (x) { (BEFORE[x] || []).forEach(function (l) { back.push(l[0]); }); }); }
    if (cols["1"].length <= ROOM) { cols["1"].forEach(function (x) { (AFTER[x] || []).forEach(function (l) { on.push(l[1]); }); }); }
    add(back, -2); add(on, 2);
    Object.keys(cols).forEach(function (k) { cols[k].sort(function (a, b) { return column(a) - column(b) || a.localeCompare(b); }); });
    return { place: place, cols: cols };
  }

  function pathway(s) {
    var before = (BEFORE[s] || []).length, after = (AFTER[s] || []).length;
    if (!before && !after) {
      return '<section class="pathway"><h3>How it connects</h3><p class="none">Florida\'s guides list no previous or next ' +
        "benchmarks for this standard.</p></section>";
    }
    var n = neighbourhood(s), CAP = 6, W = 780, NW = 136, NH = 46, GAP = 12, TOP = 26;
    var used = [-2, -1, 0, 1, 2].filter(function (d) { return n.cols[d].length; });
    var step = used.length > 1 ? (W - NW) / (used.length - 1) : 0;
    var heads = { "-2": "Two steps back", "-1": "Builds on", "0": "This standard", "1": "Leads to", "2": "Two steps on" };
    var pos = {}, tallest = 0, parts = [];
    used.forEach(function (d, i) {
      var x = used.length > 1 ? i * step : (W - NW) / 2, shown = n.cols[d].slice(0, CAP);
      tallest = Math.max(tallest, shown.length + (n.cols[d].length > CAP ? 1 : 0));
      parts.push('<text class="ph" x="' + (x + NW / 2) + '" y="14" text-anchor="middle">' + heads[d] + "</text>");
      shown.forEach(function (std, r) { pos[std] = { x: x, y: TOP + r * (NH + GAP) }; });
      if (n.cols[d].length > CAP) {
        parts.push('<text class="pm" x="' + (x + NW / 2) + '" y="' + (TOP + CAP * (NH + GAP) + 16) + '" text-anchor="middle">+' +
          (n.cols[d].length - CAP) + " more</text>");
      }
    });
    var H = TOP + Math.max(1, tallest) * (NH + GAP) + 8, edges = [];
    (D.links || []).forEach(function (l) {
      var a = pos[l[0]], b = pos[l[1]];
      if (!a || !b || n.place[l[1]] !== n.place[l[0]] + 1) { return; }
      var x1 = a.x + NW, y1 = a.y + NH / 2, x2 = b.x - 4, y2 = b.y + NH / 2, mid = (x1 + x2) / 2;
      edges.push('<path class="pe" d="M' + x1 + " " + y1 + " C" + mid + " " + y1 + " " + mid + " " + y2 + " " + x2 + " " + y2 +
        '" marker-end="url(#pw-arrow)"/>');
    });
    var nodes = Object.keys(pos).map(function (std) {
      var p = pos[std];
      return '<g class="pn' + (std === s ? " sel" : "") + '" data-node="' + std + '" tabindex="0" role="button" style="--strand:' + strandColor(strandOf(std)) +
        '" aria-label="' + esc(std + ", " + D.standards[std]) + '"><rect x="' + p.x + '" y="' + p.y + '" width="' + NW + '" height="' + NH + '" rx="8"/>' +
        '<text class="pc" x="' + (p.x + 9) + '" y="' + (p.y + 18) + '">' + shortCode(std) + "</text>" +
        '<text class="pt" x="' + (p.x + 9) + '" y="' + (p.y + 35) + '">' + esc(clip(D.standards[std], 21)) + "</text></g>";
    });
    var claim = D.standards[s] + " builds on " + before + " standard" + (before === 1 ? "" : "s") + " and leads to " + after + ".";
    var svg = '<svg class="pw" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="' + esc(claim) + '">' +
      '<defs><marker id="pw-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">' +
      '<path d="M0 0 L8 4 L0 8 Z" fill="currentColor"/></marker></defs>' + edges.join("") + parts.join("") + nodes.join("") + "</svg>";
    function list(title, items, side) {
      if (!items.length) { return ""; }
      return '<p class="pl"><b>' + title + ":</b> " + items.map(function (l) {
        return '<button type="button" class="pl-std" data-std="' + l[side] + '">' + shortCode(l[side]) + " " + esc(D.standards[l[side]]) + "</button>";
      }).join(" ") + "</p>";
    }
    return '<section class="pathway"><h3>How it connects</h3><figure><div class="pw-scroll">' + svg + "</div>" +
      "<figcaption>Read left to right: each arrow runs from a standard to one that builds on it. Click a standard to open it. " +
      SOURCE_NOTE + "</figcaption></figure>" + list("Builds on", BEFORE[s] || [], 0) + list("Leads to", AFTER[s] || [], 1) + "</section>";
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
    chips("map-grades", [["all", "All grades"]].concat(D.grades.map(function (g) { return [String(g), chipName(g)]; })), state.grade, "grade");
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

  /* ---------- connections across the grades ---------- */

  // Everything a standard rests on (back) or opens up (forward), following links all the way.
  function chain(s, forward) {
    var seen = {}, todo = [s];
    while (todo.length) {
      ((forward ? AFTER : BEFORE)[todo.pop()] || []).forEach(function (l) {
        var next = forward ? l[1] : l[0];
        if (!seen[next]) { seen[next] = true; todo.push(next); }
      });
    }
    return seen;
  }
  function filtering() { return state.grade !== "all" || state.strand !== "all" || state.query.trim() !== ""; }
  function passes(s) {
    return (state.grade === "all" || gradeOf(s) === Number(state.grade)) && (state.strand === "all" || strandOf(s) === state.strand) && matches(s);
  }
  function spanOf(set) {
    var ranks = Object.keys(set).map(rank).sort(function (a, b) { return a - b; });
    if (!ranks.length) { return ""; }
    function name(r) { return r === 9 ? "high school" : contentName(r); }
    return ranks[0] === ranks[ranks.length - 1] ? ", all in " + name(ranks[0]) : ", from " + name(ranks[0]) + " to " + name(ranks[ranks.length - 1]);
  }

  // Columns left to right: kindergarten, grades 1 to 8, then high school in the order its links give. Strands run top to bottom.
  function drawGraph() {
    var NW = 128, NH = 34, VG = 6, CG = 40, TOP = 40, BANDHEAD = 20, BANDGAP = 12, STEP = NW + CG;
    var cols = 0, firstHs = Infinity;
    Object.keys(D.order).forEach(function (s) { cols = Math.max(cols, D.order[s] + 1); if (rank(s) === 9) { firstHs = Math.min(firstHs, D.order[s]); } });
    var W = cols * STEP - CG, cells = {};
    Object.keys(D.standards).forEach(function (s) { var k = strandOf(s) + "|" + column(s); (cells[k] = cells[k] || []).push(s); });
    Object.keys(cells).forEach(function (k) { cells[k].sort(function (a, b) { return Number(a.split(".")[3]) - Number(b.split(".")[3]); }); });
    var pos = {}, bands = [], y = TOP;
    Object.keys(D.strands).forEach(function (st) {
      var rows = 0;
      for (var c = 0; c < cols; c++) { rows = Math.max(rows, (cells[st + "|" + c] || []).length); }
      if (!rows) { return; }
      for (var c2 = 0; c2 < cols; c2++) {
        (cells[st + "|" + c2] || []).forEach(function (s, i) { pos[s] = { x: c2 * STEP, y: y + BANDHEAD + i * (NH + VG) }; });
      }
      var h = BANDHEAD + rows * (NH + VG) + 4;
      bands.push({ strand: st, y: y, h: h });
      y += h + BANDGAP;
    });
    var H = y;
    var c = state.chosen && D.standards[state.chosen] ? state.chosen : null, up = {}, down = {};
    if (c) { up = chain(c, false); down = chain(c, true); }
    var dimming = filtering(), shown = 0;
    var parts = ['<svg class="gr' + (c ? " chosen" : "") + '" viewBox="-6 0 ' + (W + 12) + " " + H + '" width="' + (W + 12) + '" height="' + H +
      '" role="group" aria-label="' + esc("Standards by grade, left to right, and by strand, top to bottom, with lines from each standard to the ones it leads to.") + '">'];
    bands.forEach(function (b) {
      parts.push('<rect class="gband" x="-6" y="' + b.y + '" width="' + (W + 12) + '" height="' + b.h + '" rx="8" style="--strand:' + strandColor(b.strand) + '"/>' +
        '<text class="glabel" x="2" y="' + (b.y + 14) + '" style="--strand:' + strandColor(b.strand) + '">' + esc(D.strands[b.strand]) + "</text>");
      if (firstHs < cols) {
        parts.push('<text class="glabel" x="' + (firstHs * STEP + 2) + '" y="' + (b.y + 14) + '" style="--strand:' + strandColor(b.strand) + '">' + esc(D.strands[b.strand]) + "</text>");
      }
    });
    for (var g = 0; g < Math.min(cols, firstHs); g++) {
      parts.push('<text class="ghead" x="' + (g * STEP + NW / 2) + '" y="26" text-anchor="middle">' + gradeName(g) + "</text>");
    }
    if (firstHs < cols) {
      var x1 = firstHs * STEP, x2 = W;
      parts.push('<text class="ghead" x="' + ((x1 + x2) / 2) + '" y="14" text-anchor="middle">High school, in the order Florida\'s links give</text>' +
        '<path class="gbracket" d="M' + x1 + " 30 V24 H" + x2 + ' V30"/>');
    }
    (D.links || []).forEach(function (l) {
      var a = pos[l[0]], b = pos[l[1]];
      if (!a || !b) { return; }
      var on = c && ((up[l[0]] && (up[l[1]] || l[1] === c)) || ((l[0] === c || down[l[0]]) && down[l[1]]));
      var direct = c && (l[0] === c || l[1] === c);
      var xa = a.x + NW, ya = a.y + NH / 2, xb = b.x, yb = b.y + NH / 2, bend = Math.max(28, (xb - xa) / 2);
      parts.push('<path class="ge ' + (direct ? "on direct" : on ? "on" : "") + '" d="M' + xa + " " + ya + " C" + (xa + bend) + " " + ya + " " + (xb - bend) + " " + yb + " " + xb + " " + yb + '"/>');
    });
    Object.keys(pos).forEach(function (s) {
      var p = pos[s], cls = "gn";
      if (s === c) { cls += " sel"; } else if (up[s]) { cls += " up"; } else if (down[s]) { cls += " down"; }
      if (c && s !== c && ((BEFORE[c] || []).some(function (l) { return l[0] === s; }) || (AFTER[c] || []).some(function (l) { return l[1] === s; }))) { cls += " next"; }
      if (dimming && !passes(s)) { cls += " dim"; } else { shown++; }
      parts.push('<g class="' + cls + '" data-gnode="' + s + '" tabindex="0" role="button" style="--strand:' + strandColor(strandOf(s)) + '" aria-label="' +
        esc(s + ", " + D.standards[s]) + '"><rect x="' + p.x + '" y="' + p.y + '" width="' + NW + '" height="' + NH + '" rx="6"/>' +
        '<text class="gc" x="' + (p.x + 7) + '" y="' + (p.y + 14) + '">' + shortCode(s) + "</text>" +
        '<text class="gt" x="' + (p.x + 7) + '" y="' + (p.y + 27) + '">' + esc(clip(D.standards[s], 19)) + "</text></g>");
    });
    parts.push("</svg>");
    var nUp = Object.keys(up).length, nDown = Object.keys(down).length, bar;
    if (c) {
      var rests = nUp ? "rests on " + nUp + " standard" + (nUp === 1 ? "" : "s") + spanOf(up) : "is a starting point: Florida lists nothing before it";
      var opens = nDown ? "opens up " + nDown + spanOf(down) : "Florida lists nothing after it";
      bar = '<p><b>' + shortCode(c) + " " + esc(D.standards[c]) + "</b> " + rests + ", and " + opens + ". Its direct links are drawn strongest.</p>" +
        '<button type="button" class="copy" data-std="' + c + '">Open ' + shortCode(c) + '</button><button type="button" class="copy plain" data-clear="1">Clear</button>';
    } else {
      bar = "<p>Choose a standard to light up everything it rests on, back to kindergarten, and everything it opens up, through high school. Choose it again to open it.</p>";
    }
    var dropped = (D.alignment || {}).dropped || 0;
    $("map-graph").innerHTML = '<div class="chain-bar" data-chain-up="' + nUp + '" data-chain-down="' + nDown + '">' + bar + "</div>" +
      '<figure class="graph"><div class="graph-scroll">' + parts.join("") + "</div><figcaption>Each line runs from a standard to one that builds on it, " +
      "left to right. " + SOURCE_NOTE + " Kindergarten and grades 1 to 8 have a column each; high school standards are spread over columns in the order the links " +
      "give. " + dropped + " of Florida's links between standards are left out because they ran backward, stayed within one grade, or contradicted another link." +
      "</figcaption></figure>";
    document.documentElement.dataset.mapStandards = String(shown);
  }
  // Scroll the map sideways so the chosen standard is in the middle; the page itself does not move.
  function reveal(s) {
    var node = document.querySelector('[data-gnode="' + s + '"]'), box = document.querySelector(".graph-scroll");
    if (node && box && node.getBBox) {
      var b = node.getBBox();
      box.scrollLeft = Math.max(0, b.x + b.width / 2 - box.clientWidth / 2);
    }
    return node;
  }

  function drawView() {
    var graph = state.view === "connections";
    document.querySelectorAll("[data-view]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.view === state.view)); });
    $("map-cards").hidden = graph; $("map-graph").hidden = !graph;
    document.documentElement.dataset.mapView = state.view;
    if (graph) { drawGraph(); } else { drawCards(); }
  }
  function where() {
    if (state.open) { return "#" + toHash(state.open); }
    if (state.view === "connections") { return "#connections" + (state.chosen ? "-" + toHash(state.chosen) : ""); }
    return location.pathname + location.search;
  }
  function remember() { try { history.replaceState(null, "", where()); } catch (e) { /* not allowed here */ } }
  function choose(s) {
    if (state.chosen === s) { open(s); return; }
    state.chosen = s; drawGraph(); remember();
    var again = reveal(s);
    if (again) { again.focus({ preventScroll: true }); }
  }

  function request(benchmark, gap) {
    var love = state.theme.trim().replace(/[.\s]+$/, "");
    var theme = love ? " Theme: " + love + ". Set the problems in that world and make the pages look like it." : "";
    return "Make a lesson pack for " + contentName(benchmark.grade) + " content, Florida benchmark " + benchmark.code + ": " +
      benchmark.summary + " The gap: " + (gap || "[describe what your student does]") + "." + theme + " Language: " + (state.lang.trim().replace(/[.\s]+$/, "") || "English") + ".";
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
      '<label class="love">What language do your students read? <input id="map-lang" type="text" maxlength="60" ' +
      'placeholder="English, Spanish, Haitian Creole, or two side by side" value="' + esc(state.lang) + '"></label></div>' + pathway(s)];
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
        '<p class="bench-text">' + esc(b.summary) + "</p>" + accessOf(b.code) +
        (ideas.length ? '<ul class="ideas">' + ideas.join("") + "</ul>"
                      : '<p class="none">No common mistakes are listed for this benchmark. Describe the gap you see in your own words.</p>') +
        '<button type="button" class="copy plain" data-copy="' + b.code + '||">Copy a request with your own gap</button></section>');
    });
    body.innerHTML = parts.join("");
    panel.hidden = false; $("map-backdrop").hidden = false;
    document.body.classList.add("panel-open");
  }

  // A benchmark's Access Points, for students taught on Florida's alternate standards, each linked to its page.
  function accessOf(code) {
    var points = (D.access || {})[code];
    if (!points || !points.length) { return ""; }
    return '<p class="bench-access">Access points: ' + points.map(function (one) {
      return '<a href="' + esc(D.accessPdf) + "#page=" + one[1] + '" target="_blank" rel="noopener">' + esc(one[0]) + "</a>";
    }).join(", ") + "</p>";
  }

  function drawFoot() {
    var mapped = D.benchmarks.filter(function (b) { return b.topics.length; }).length;
    $("map-foot").innerHTML = "<p>" + D.benchmarks.length + " benchmarks in " + Object.keys(D.standards).length + " standards. " +
      "Codes and page numbers point to the Florida Department of Education's <a href=\"" + esc(D.source.pdf) + "\" target=\"_blank\" rel=\"noopener\">" +
      "B.E.S.T. Standards for Mathematics</a>. The descriptions on this page are this project's own short wording; the official " +
      "text is the standard. Links between standards come from the Vertical Alignment lists in Florida's <a href=\"" +
      esc((D.alignment || {}).url || "") + "\" target=\"_blank\" rel=\"noopener\">B.E.S.T. Instructional Guides for Mathematics</a>, " +
      "from the " + ((D.alignment || {}).guides || []).length + " guides published as Word files. Lesson ideas come from <a href=\"https://github.com/withmarbleapp/os-taxonomy\" target=\"_blank\" rel=\"noopener\">" +
      "Marble's os-taxonomy</a> (CC BY-SA 4.0), matched to " + mapped + " of the benchmarks. They were written by AI models and are " +
      "suggestions, not findings about any student.</p>" +
      "<p>Florida's thinking and reasoning practices, which every lesson is to use: " + (D.practices || []).map(function (p) {
        return (p.page ? '<a href="' + esc(D.source.pdf) + "#page=" + p.page + '" target="_blank" rel="noopener">' + esc(p.code) + "</a>" : esc(p.code)) +
          " " + esc(p.words);
      }).join(" ") + " A benchmark's access points, for students taught on Florida's alternate standards, link to their page in " +
      'Florida\'s <a href="' + esc(D.accessPdf || "") + '" target="_blank" rel="noopener">Access Points</a>.</p>';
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
        var before = button.textContent; button.textContent = "Copied. Paste it into your Teacher Kit chat";
        setTimeout(function () { button.textContent = before; }, 2200);
      }, fallback);
    } else { fallback(); }
  }

  function open(standard) {
    lastFocus = document.activeElement;
    state.open = standard; drawPanel();
    $("map-close").focus();
    remember();
  }
  function close() {
    state.open = null; drawPanel();
    remember();
    if (lastFocus && lastFocus.focus) { lastFocus.focus(); }
  }

  document.addEventListener("click", function (event) {
    if (event.target.id === "map-backdrop") { close(); return; }
    var gnode = event.target.closest && event.target.closest("[data-gnode]");
    if (gnode) { choose(gnode.getAttribute("data-gnode")); return; }
    var node = event.target.closest && event.target.closest("[data-node]");
    if (node) { open(node.getAttribute("data-node")); $("map-detail").scrollTop = 0; return; }
    var t = event.target.closest("button");
    if (!t) { return; }
    if (t.id === "map-close") { close(); return; }
    if (t.dataset.view) { state.view = t.dataset.view; drawView(); remember(); return; }
    if (t.dataset.clear) { state.chosen = null; drawGraph(); remember(); return; }
    if (t.dataset.grade) { state.grade = t.dataset.grade; drawFilters(); drawView(); return; }
    if (t.dataset.strand) { state.strand = t.dataset.strand; drawFilters(); drawView(); return; }
    if (t.dataset.std) { open(t.dataset.std); $("map-detail").scrollTop = 0; return; }
    if (t.dataset.copy !== undefined) {
      var parts = t.dataset.copy.split("|"), b = D.benchmarks.find(function (x) { return x.code === parts[0]; });
      var gap = parts[1] ? D.topics[parts[1]].mistakes[Number(parts[2])].pattern.replace(/[.\s]+$/, "") : "";
      copy(request(b, gap), t);
    }
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && state.open) { close(); return; }
    if (e.key === "Escape" && state.view === "connections" && state.chosen) { state.chosen = null; drawGraph(); remember(); return; }
    var gnode = e.target.closest && e.target.closest("[data-gnode]");
    if (gnode && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); choose(gnode.getAttribute("data-gnode")); return; }
    var node = e.target.closest && e.target.closest("[data-node]");
    if (node && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); open(node.getAttribute("data-node")); $("map-detail").scrollTop = 0; }
  });
  $("map-search").addEventListener("input", function (e) { state.query = e.target.value; drawView(); });
  document.addEventListener("input", function (e) {
    if (e.target.id === "map-theme") { state.theme = e.target.value; }
    if (e.target.id === "map-lang") { state.lang = e.target.value; }
  });

  // The address can ask for a standard (#MA-6-AR-3), the connections (#connections) or a chain (#connections-MA-6-AR-3).
  var hash = (location.hash || "").replace(/^#/, "");
  if (hash.indexOf("connections") === 0) {
    state.view = "connections";
    var picked = fromHash(hash.slice("connections-".length));
    if (D.standards[picked]) { state.chosen = picked; }
  }
  drawFilters(); drawView(); drawFoot();
  if (state.view === "connections" && state.chosen) { reveal(state.chosen); }
  var asked = fromHash(hash);
  if (D.standards[asked]) { state.open = asked; drawPanel(); }
  document.documentElement.dataset.map = "ready";
})();

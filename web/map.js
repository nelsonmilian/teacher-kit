// Standards Map: a card for every group of standards, by grade, for each framework the kit has. A card opens a panel
// with its standards, the mistakes students commonly make on each where the kit has them, and a request for the
// Teacher Kit. Where the kit has a framework's links between its standards, Connections draws them across the grades.
(function () {
  "use strict";

  var ALL = JSON.parse(document.getElementById("map-data").textContent).frameworks;
  var D = ALL[0];
  var $ = function (id) { return document.getElementById(id); };
  // A domain's colour, by its place in its framework's list: Florida's strands keep one each.
  var COLOURS = ["--nso", "--fr", "--ar", "--f", "--m", "--gr", "--t", "--dp", "--fl", "--lt", "--c"];
  var state = { grade: "all", strand: "all", query: "", open: null, theme: "", lang: "English", view: "cards", chosen: null };
  var lastFocus = null;

  function esc(text) { return String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  function strandColor(code) {
    var at = Object.keys(D.strands).indexOf(code);
    return "var(" + (at < 0 ? "--focus" : COLOURS[at % COLOURS.length]) + ")";
  }
  function gradeOf(standard) { return D.details[standard].grade; }
  function strandOf(standard) { return D.details[standard].strand; }
  function upper(text) { return text.charAt(0).toUpperCase() + text.slice(1); }
  // A band of several grades, as Florida's high school is, is named by its grades too.
  function gradeName(g) { var name = upper(D.gradeNames[g]); return g === "9-12" ? name + ", grades 9 to 12" : name; }
  function chipName(g) { return upper(D.gradeNames[g]); }
  function contentName(g) { return D.gradeNames[g]; }
  function plural(n, word) { return n + " " + word + (n === 1 ? "" : "s"); }
  function benchmarksOf(standard) { return D.benchmarks.filter(function (b) { return b.standard === standard; }); }
  function ideasOf(benchmark) {
    return benchmark.topics.reduce(function (n, id) { return n + (D.topics[id] ? D.topics[id].mistakes.length : 0); }, 0);
  }
  // A link is a URL, or [document, page] with the document named once in D.docs.
  function href(link) { return typeof link === "string" ? link : D.docs[link[0]] + "#page=" + link[1]; }
  function cite(link, words) {
    var page = typeof link === "string" ? "" : ", p. " + link[1];
    return '<a class="cite" href="' + esc(href(link)) + '" target="_blank" rel="noopener">' + esc(words || "Official text") + page + "</a>";
  }
  // Stable lossless bookmarks: #<framework-id>/<cluster-or-first-member-key> (and #connections/<id>[/<key>]).
  // Positional #fN-... hashes and missing/ambiguous targets stay safely closed.
  function cardKey(s) { return (D.details[s] && D.details[s].key) || s; }
  function encodeSeg(text) { return encodeURIComponent(String(text)); }
  function decodeSeg(text) {
    try { return decodeURIComponent(text); } catch (e) { return null; }
  }
  function toHash(standard) { return encodeSeg(D.id) + "/" + encodeSeg(cardKey(standard)); }
  function findInFramework(fw, target) {
    if (!fw || !target) { return ""; }
    var byKey = Object.keys(fw.standards).filter(function (s) {
      return ((fw.details[s] && fw.details[s].key) || s) === target;
    });
    if (byKey.length === 1) { return byKey[0]; }
    if (byKey.length > 1) { return ""; }
    if (fw.standards[target] && fw.details[target] && fw.details[target].authored) { return target; }
    var byMember = {};
    (fw.benchmarks || []).forEach(function (b) { if (b.code === target) { byMember[b.standard] = true; } });
    var members = Object.keys(byMember);
    return members.length === 1 ? members[0] : "";
  }
  function frameworkIndex(id) {
    for (var i = 0; i < ALL.length; i++) { if (ALL[i].id === id) { return i; } }
    return -1;
  }
  function parseHash(raw) {
    var fallback = { at: 0, view: "cards", open: null, chosen: null };
    var hash = (raw || "").replace(/^#/, "");
    if (!hash) { return fallback; }
    if (hash === "connections") {
      var linked = ALL.findIndex(function (fw) { return !!fw.links; });
      var at = linked >= 0 ? linked : 0;
      return { at: at, view: ALL[at].links ? "connections" : "cards", open: null, chosen: null };
    }
    if (hash.indexOf("connections/") === 0) {
      var cparts = hash.slice("connections/".length).split("/");
      if (cparts.length < 1 || cparts.length > 2) { return fallback; }
      var cfw = decodeSeg(cparts[0]);
      var cat = cfw ? frameworkIndex(cfw) : -1;
      if (cat < 0) { return fallback; }
      var chosen = null;
      if (cparts.length === 2) {
        var ckey = decodeSeg(cparts[1]);
        var cstd = ckey ? findInFramework(ALL[cat], ckey) : "";
        if (ALL[cat].links && cstd) { chosen = cstd; }
      }
      return { at: cat, view: ALL[cat].links ? "connections" : "cards", open: null, chosen: chosen };
    }
    if (hash.indexOf("/") >= 0) {
      var parts = hash.split("/");
      if (parts.length !== 2) { return fallback; }
      var fwId = decodeSeg(parts[0]), key = decodeSeg(parts[1]);
      var idx = fwId ? frameworkIndex(fwId) : -1;
      if (idx < 0) { return fallback; }
      var std = key ? findInFramework(ALL[idx], key) : "";
      return { at: idx, view: "cards", open: std || null, chosen: null };
    }
    return fallback;
  }
  function shortCode(s) {
    var code = D.details[s].code;
    return code.indexOf(D.prefix) === 0 ? code.slice(D.prefix.length) : code;
  }

  /* ---------- how standards connect ---------- */

  // Links are [before, after], from the framework's vertical alignment. D.order gives each standard's column: a grade
  // one each, then a band of grades in the order the links give.
  var BEFORE = {}, AFTER = {};
  function index() {
    BEFORE = {}; AFTER = {};
    (D.links || []).forEach(function (l) {
      (AFTER[l[0]] = AFTER[l[0]] || []).push(l);
      (BEFORE[l[1]] = BEFORE[l[1]] || []).push(l);
    });
  }
  function rank(s) { return D.grades.indexOf(gradeOf(s)); }
  function column(s) { return D.order[s]; }
  function clip(text, n) { return text.length > n ? text.slice(0, n - 1).trim() + "…" : text; }
  function sourceNote() {
    var a = D.alignment || {};
    return (a.project ? a.name : "Links come from " + (a.name || "the framework's guides")) + ". " + (a.note || "");
  }

  // Who lists the links: the framework's guides, or this project where the framework publishes none.
  function lister() { return (D.alignment || {}).project ? "this map lists" : "the guides list"; }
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
    if (!D.links) { return ""; }
    var before = (BEFORE[s] || []).length, after = (AFTER[s] || []).length;
    if (!before && !after) {
      return '<section class="pathway"><h3>How it connects</h3><p class="none">' + upper(lister()) + ' no previous or next ' +
        D.noun + "s for this standard.</p></section>";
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
      edges.push('<path class="pe' + (l[2] === "soft" ? " soft" : "") + '" d="M' + x1 + " " + y1 + " C" + mid + " " + y1 + " " + mid + " " + y2 + " " + x2 + " " + y2 +
        '" marker-end="url(#pw-arrow)"/>');
    });
    var nodes = Object.keys(pos).map(function (std) {
      var p = pos[std];
      return '<g class="pn' + (std === s ? " sel" : "") + '" data-node="' + esc(std) + '" tabindex="0" role="button" style="--strand:' + strandColor(strandOf(std)) +
        '" aria-label="' + esc(std + ", " + D.standards[std]) + '"><rect x="' + p.x + '" y="' + p.y + '" width="' + NW + '" height="' + NH + '" rx="8"/>' +
        '<text class="pc" x="' + (p.x + 9) + '" y="' + (p.y + 18) + '">' + esc(shortCode(std)) + "</text>" +
        '<text class="pt" x="' + (p.x + 9) + '" y="' + (p.y + 35) + '">' + esc(clip(D.standards[std], 21)) + "</text></g>";
    });
    var claim = D.standards[s] + " builds on " + plural(before, "standard") + " and leads to " + after + ".";
    var svg = '<svg class="pw" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="' + esc(claim) + '">' +
      '<defs><marker id="pw-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">' +
      '<path d="M0 0 L8 4 L0 8 Z" fill="currentColor"/></marker></defs>' + edges.join("") + parts.join("") + nodes.join("") + "</svg>";
    function list(title, items, side) {
      if (!items.length) { return ""; }
      // Links that come with a reason give it, and say whether the earlier standard is needed or only helps.
      if (items[0][3]) {
        return '<p class="pl"><b>' + title + ':</b></p><ul class="pl-why">' + items.map(function (l) {
          return '<li><button type="button" class="pl-std" data-std="' + esc(l[side]) + '">' + esc(shortCode(l[side])) + " " + esc(D.standards[l[side]]) +
            "</button> <b>" + (l[2] === "hard" ? "Needed first." : "Helps.") + "</b> " + esc(l[3]) + " <span>(" + esc(l[4]) + ")</span></li>";
        }).join("") + "</ul>";
      }
      return '<p class="pl"><b>' + title + ":</b> " + items.map(function (l) {
        return '<button type="button" class="pl-std" data-std="' + esc(l[side]) + '">' + esc(shortCode(l[side])) + " " + esc(D.standards[l[side]]) + "</button>";
      }).join(" ") + "</p>";
    }
    return '<section class="pathway"><h3>How it connects</h3><figure><div class="pw-scroll">' + svg + "</div>" +
      "<figcaption>Read left to right: each arrow runs from a standard to one that builds on it. Click a standard to open it. " +
      ((D.alignment || {}).project ? "A solid arrow means needed first; a dashed arrow means it helps. " : "") +
      sourceNote() + "</figcaption></figure>" + list("Builds on", BEFORE[s] || [], 0) + list("Leads to", AFTER[s] || [], 1) + "</section>";
  }

  function matches(standard) {
    var q = state.query.trim().toLowerCase();
    if (!q) { return true; }
    var parts = [standard, D.details[standard].code, D.standards[standard], D.details[standard].description || ""];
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
      return '<button type="button" data-' + attr + '="' + esc(o[0]) + '" aria-pressed="' + (current === o[0]) + '"' + style + ">" + esc(o[1]) + "</button>";
    }).join("");
  }
  function drawFilters() {
    chips("map-grades", [["all", "All grades"]].concat(D.grades.map(function (g) { return [g, chipName(g)]; })), state.grade, "grade");
    // The domains of the grade chosen, or of every grade.
    var shown = {};
    Object.keys(D.details).forEach(function (s) { if (state.grade === "all" || gradeOf(s) === state.grade) { shown[strandOf(s)] = true; } });
    chips("map-strands", [["all", "All domains"]].concat(Object.keys(D.strands).filter(function (s) { return shown[s]; }).map(function (s) {
      return [s, D.strands[s], strandColor(s)];
    })), state.strand, "strand");
    var views = document.querySelector(".views");
    if (views) { views.hidden = !D.links; }
  }

  function card(standard) {
    var benchmarks = benchmarksOf(standard), ideas = benchmarks.reduce(function (n, b) { return n + ideasOf(b); }, 0);
    var detail = D.details[standard], strand = strandOf(standard);
    return '<article class="card" style="--strand:' + strandColor(strand) + '">' +
      '<button type="button" class="card-open" data-std="' + esc(standard) + '" aria-haspopup="dialog">' +
      '<span class="card-code">' + esc(shortCode(standard)) + (D.strands[strand] ? " · " + esc(D.strands[strand]) : "") + "</span>" +
      '<span class="card-title">' + esc(D.standards[standard]) + "</span>" +
      '<span class="card-text">' + esc(detail.description || "") + "</span>" +
      '<span class="card-meta">' + plural(benchmarks.length, D.noun) + " · " +
      (ideas ? plural(ideas, "lesson idea") : "describe your own gap") + "</span></button>" +
      (detail.link ? '<p class="card-cite">' + cite(detail.link) + "</p>" : "") + "</article>";
  }

  function drawCards() {
    var grades = state.grade === "all" ? D.grades : [state.grade], parts = [], shown = 0;
    grades.forEach(function (g) {
      var standards = Object.keys(D.standards).filter(function (s) {
        return gradeOf(s) === g && (state.strand === "all" || strandOf(s) === state.strand) && matches(s);
      });
      if (!standards.length) { return; }
      shown += standards.length;
      parts.push('<section class="grade"><h2>' + esc(gradeName(g)) + " <span>" + plural(standards.length, "group") +
        '</span></h2><div class="cards">' + standards.map(card).join("") + "</div></section>");
    });
    $("map-cards").innerHTML = parts.join("") || '<p class="empty">Nothing matches. Try fewer words, or all grades and domains.</p>';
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
    return (state.grade === "all" || gradeOf(s) === state.grade) && (state.strand === "all" || strandOf(s) === state.strand) && matches(s);
  }
  function spanOf(set) {
    var ranks = Object.keys(set).map(rank).sort(function (a, b) { return a - b; });
    if (!ranks.length) { return ""; }
    function name(r) { return contentName(D.grades[r]); }
    return ranks[0] === ranks[ranks.length - 1] ? ", all in " + name(ranks[0]) : ", from " + name(ranks[0]) + " to " + name(ranks[ranks.length - 1]);
  }

  // Columns left to right: a grade each, then a band of grades in the order its links give. Domains run top to bottom.
  function drawGraph() {
    var NW = 128, NH = 34, VG = 6, CG = 40, TOP = 40, BANDHEAD = 20, BANDGAP = 12, STEP = NW + CG;
    var cols = 0, firstBand = Infinity;
    Object.keys(D.order).forEach(function (s) {
      cols = Math.max(cols, D.order[s] + 1);
      if ((D.spread || []).indexOf(gradeOf(s)) >= 0) { firstBand = Math.min(firstBand, D.order[s]); }
    });
    var W = cols * STEP - CG, cells = {};
    Object.keys(D.standards).forEach(function (s) { var k = strandOf(s) + "|" + column(s); (cells[k] = cells[k] || []).push(s); });
    Object.keys(cells).forEach(function (k) { cells[k].sort(function (a, b) { return a.localeCompare(b, undefined, { numeric: true }); }); });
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
      '" role="group" aria-label="' + esc("Standards by grade, left to right, and by domain, top to bottom, with lines from each standard to the ones it leads to.") + '">'];
    bands.forEach(function (b) {
      parts.push('<rect class="gband" x="-6" y="' + b.y + '" width="' + (W + 12) + '" height="' + b.h + '" rx="8" style="--strand:' + strandColor(b.strand) + '"/>' +
        '<text class="glabel" x="2" y="' + (b.y + 14) + '" style="--strand:' + strandColor(b.strand) + '">' + esc(D.strands[b.strand]) + "</text>");
      if (firstBand > 0 && firstBand < cols) {
        parts.push('<text class="glabel" x="' + (firstBand * STEP + 2) + '" y="' + (b.y + 14) + '" style="--strand:' + strandColor(b.strand) + '">' + esc(D.strands[b.strand]) + "</text>");
      }
    });
    for (var g = 0; g < Math.min(cols, firstBand); g++) {
      parts.push('<text class="ghead" x="' + (g * STEP + NW / 2) + '" y="26" text-anchor="middle">' + esc(gradeName(D.grades[g])) + "</text>");
    }
    if (firstBand < cols) {
      var x1 = firstBand * STEP, x2 = W, banded = D.spread[0];
      parts.push('<text class="ghead" x="' + ((x1 + x2) / 2) + '" y="14" text-anchor="middle">' + esc(chipName(banded)) + ", in the order the links give</text>" +
        '<path class="gbracket" d="M' + x1 + " 30 V24 H" + x2 + ' V30"/>');
    }
    (D.links || []).forEach(function (l) {
      var a = pos[l[0]], b = pos[l[1]];
      if (!a || !b) { return; }
      var on = c && ((up[l[0]] && (up[l[1]] || l[1] === c)) || ((l[0] === c || down[l[0]]) && down[l[1]]));
      var direct = c && (l[0] === c || l[1] === c);
      var xa = a.x + NW, ya = a.y + NH / 2, xb = b.x, yb = b.y + NH / 2, bend = Math.max(28, (xb - xa) / 2);
      // A link this project wrote bends under a box that stands between its ends: a line behind the box reads as two links.
      var under = (D.alignment || {}).project && ya === yb && Object.keys(pos).some(function (s) {
        return pos[s].y === a.y && pos[s].x > a.x && pos[s].x < b.x;
      }) ? NH - 6 : 0;
      parts.push('<path class="ge ' + (l[2] === "soft" ? "soft " : "") + (direct ? "on direct" : on ? "on" : "") + '" d="M' + xa + " " + ya + " C" + (xa + bend) + " " + (ya + under) + " " + (xb - bend) + " " + (yb + under) + " " + xb + " " + yb + '"/>');
    });
    Object.keys(pos).forEach(function (s) {
      var p = pos[s], cls = "gn";
      if (s === c) { cls += " sel"; } else if (up[s]) { cls += " up"; } else if (down[s]) { cls += " down"; }
      if (c && s !== c && ((BEFORE[c] || []).some(function (l) { return l[0] === s; }) || (AFTER[c] || []).some(function (l) { return l[1] === s; }))) { cls += " next"; }
      if (dimming && !passes(s)) { cls += " dim"; } else { shown++; }
      parts.push('<g class="' + cls + '" data-gnode="' + esc(s) + '" tabindex="0" role="button" style="--strand:' + strandColor(strandOf(s)) + '" aria-label="' +
        esc(s + ", " + D.standards[s]) + '"><rect x="' + p.x + '" y="' + p.y + '" width="' + NW + '" height="' + NH + '" rx="6"/>' +
        '<text class="gc" x="' + (p.x + 7) + '" y="' + (p.y + 14) + '">' + esc(shortCode(s)) + "</text>" +
        '<text class="gt" x="' + (p.x + 7) + '" y="' + (p.y + 27) + '">' + esc(clip(D.standards[s], 19)) + "</text></g>");
    });
    parts.push("</svg>");
    var nUp = Object.keys(up).length, nDown = Object.keys(down).length, bar;
    if (c) {
      var rests = nUp ? "rests on " + plural(nUp, "standard") + spanOf(up) : "is a starting point: " + lister() + " nothing before it";
      var opens = nDown ? "opens up " + nDown + spanOf(down) : lister() + " nothing after it";
      bar = '<p><b>' + esc(shortCode(c)) + " " + esc(D.standards[c]) + "</b> " + rests + ", and " + opens + ". Its direct links are drawn strongest.</p>" +
        '<button type="button" class="copy" data-std="' + esc(c) + '">Open ' + esc(shortCode(c)) + '</button><button type="button" class="copy plain" data-clear="1">Clear</button>';
    } else {
      bar = "<p>Choose a standard to light up everything it rests on" + (D.grades.length > 1 ? ", back to the first grade," : "") + " and everything it opens up. Choose it again to open it.</p>";
    }
    var dropped = (D.alignment || {}).dropped || 0;
    $("map-graph").innerHTML = '<div class="chain-bar" data-chain-up="' + nUp + '" data-chain-down="' + nDown + '">' + bar + "</div>" +
      '<figure class="graph"><div class="graph-scroll">' + parts.join("") + "</div><figcaption>Each line runs from a standard to one that builds on it, " +
      "left to right. " + sourceNote() + ((D.alignment || {}).project ? " A solid line means needed first; a dashed line means it helps. The columns are the order the links give, not ages or weeks."
        : " Each grade has a column; a band of grades is spread over columns in the order the links " +
      "give. " + dropped + " of the links between standards are left out because they ran backward, stayed within one grade, or contradicted another link.") +
      "</figcaption></figure>";
    document.documentElement.dataset.mapStandards = String(shown);
  }
  // Scroll the map sideways so the chosen standard is in the middle; the page itself does not move.
  function reveal(s) {
    var node = Array.prototype.find.call(document.querySelectorAll("[data-gnode]"), function (el) {
      return el.getAttribute("data-gnode") === s;
    }), box = document.querySelector(".graph-scroll");
    if (node && box && node.getBBox) {
      var b = node.getBBox();
      box.scrollLeft = Math.max(0, b.x + b.width / 2 - box.clientWidth / 2);
    }
    return node;
  }

  function drawView() {
    if (!D.links) { state.view = "cards"; }
    var graph = state.view === "connections";
    document.querySelectorAll("[data-view]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.view === state.view)); });
    $("map-cards").hidden = graph; $("map-graph").hidden = !graph;
    document.documentElement.dataset.mapView = state.view;
    if (graph) { drawGraph(); } else { drawCards(); }
  }
  function where() {
    if (state.open) { return "#" + toHash(state.open); }
    if (state.view === "connections") {
      return "#connections/" + encodeSeg(D.id) + (state.chosen ? "/" + encodeSeg(cardKey(state.chosen)) : "");
    }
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
    return "Make a lesson pack for " + contentName(benchmark.grade) + " content, " + D.noun + " " + benchmark.code + " of " + D.short +
      " (cite it under " + D.id + ")" + (benchmark.summary ? ": " + benchmark.summary : ".") + " The gap: " +
      (gap || "[describe what your student does]") + "." + theme + " Language: " + (state.lang.trim().replace(/[.\s]+$/, "") || "English") + ".";
  }

  function drawPanel() {
    var s = state.open, panel = $("map-panel"), body = $("map-detail");
    if (!s || !D.standards[s]) {
      panel.hidden = true; $("map-backdrop").hidden = true; document.body.classList.remove("panel-open");
      return;
    }
    var detail = D.details[s];
    panel.style.setProperty("--strand", strandColor(strandOf(s)));
    var parts = ['<header class="panel-head"><p class="code">' + esc(detail.code) + " · " + esc(gradeName(gradeOf(s))) +
      (D.strands[strandOf(s)] ? " · " + esc(D.strands[strandOf(s)]) : "") + "</p>" +
      '<h2 id="map-panel-title">' + esc(D.standards[s]) + "</h2>" + (detail.description ? "<p>" + esc(detail.description) + "</p>" : "") +
      (detail.link ? "<p>" + cite(detail.link, "Read the official standard") + "</p>" : "") + "</header>" +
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
            '<button type="button" class="copy" data-copy="' + esc(b.code) + "|" + id + "|" + i + '">Copy request for this gap</button></li>');
        });
      });
      parts.push('<section class="bench"><div class="bench-head"><b>' + esc(b.code) + "</b>" + cite(b.link) + "</div>" +
        '<p class="bench-text">' + esc(b.summary || "Its wording is in the source: follow the link.") + "</p>" + accessOf(b.code) +
        (ideas.length ? '<ul class="ideas">' + ideas.join("") + "</ul>"
                      : '<p class="none">No common mistakes are listed for this ' + D.noun + ". Describe the gap you see in your own words.</p>") +
        '<button type="button" class="copy plain" data-copy="' + esc(b.code) + '||">Copy a request with your own gap</button></section>');
    });
    body.innerHTML = parts.join("");
    panel.hidden = false; $("map-backdrop").hidden = false;
    document.body.classList.add("panel-open");
  }

  // A standard's access points, for students taught on alternate standards, each linked to its page.
  function accessOf(code) {
    var points = (D.access || {})[code];
    if (!points || !points.length) { return ""; }
    return '<p class="bench-access">Access points: ' + points.map(function (one) {
      return '<a href="' + esc(href(one[1])) + '" target="_blank" rel="noopener">' + esc(one[0]) + "</a>";
    }).join(", ") + "</p>";
  }

  function drawFoot() {
    var mapped = D.benchmarks.filter(function (b) { return b.topics.length; }).length, a = D.alignment;
    var parts = ["<p>" + plural(D.benchmarks.length, D.noun) + " in " + plural(Object.keys(D.standards).length, "group") + ". " +
      'Codes link to <a href="' + esc(D.source.url) + '" target="_blank" rel="noopener">' + esc(D.source.document) + "</a>. " +
      (D.text ? "The text beside a code is the catalog's; the official text is the standard."
              : "Its wording is not printed on this page: follow a code's link to read it.") +
      (a && a.project ? " " + esc(sourceNote()) + " Page numbers after a reason are in " + (a.references || []).map(function (r) {
        return '<a href="' + esc(r.url) + '" target="_blank" rel="noopener">' + esc(r.document) + "</a>";
      }).join(" and ") + "." : a ? " Links between standards come from the lists in " + '<a href="' + esc(a.url || "") + '" target="_blank" rel="noopener">' + esc(a.name || "") +
           "</a>, from " + plural((a.guides || []).length, "guide") + "." : "") +
      (mapped ? ' Lesson ideas come from <a href="https://github.com/withmarbleapp/os-taxonomy" target="_blank" rel="noopener">' +
        "Marble's os-taxonomy</a> (CC BY-SA 4.0), matched to " + mapped + " of the " + D.noun + "s. They were written by AI models and are " +
        "suggestions, not findings about any student." : "") + "</p>"];
    // The practices of every level, and a level's own where the framework gives levels their own practices.
    var every = (D.practices || []).filter(function (p) { return !p.grade; }),
        own = (D.practices || []).filter(function (p) { return p.grade && p.grade === state.grade; }),
        levelGrades = {};
    (D.practices || []).forEach(function (p) { if (p.grade) { levelGrades[p.grade] = true; } });
    var hasLevelPractices = Object.keys(levelGrades).length > 0,
        allLevelsHavePractices = hasLevelPractices && D.grades.every(function (g) { return !!levelGrades[g]; });
    function listed(practices) {
      return practices.map(function (p) {
        return '<a href="' + esc(href(p.link)) + '" target="_blank" rel="noopener">' + esc(p.code) + "</a>" + (p.words ? " " + esc(p.words) : "");
      }).join(" ");
    }
    if (every.length) { parts.push("<p>Its practices, which a lesson cites beside a standard: " + listed(every) + "</p>"); }
    if (own.length) {
      parts.push('<p class="map-practices">The practices of ' + esc(contentName(state.grade)) + ", which a lesson cites beside a standard: " + listed(own) + "</p>");
    } else if (hasLevelPractices && state.grade === "all") {
      parts.push("<p>" + (allLevelsHavePractices ? "Each of its levels has its own practices" : "Some levels have their own practices") +
        ", which a lesson cites beside a standard: choose a level to see them.</p>");
    }
    if (Object.keys(D.access || {}).length) {
      parts.push("<p>A " + D.noun + "'s access points, for students taught on alternate standards, link to their page in their document.</p>");
    }
    $("map-foot").innerHTML = parts.join("");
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

  // Switch to another framework: its cards from the start, with nothing open or chosen.
  function pick(at) {
    D = ALL[at];
    state.grade = "all"; state.strand = "all"; state.open = null; state.chosen = null;
    index();
    var span = D.grades.length ? contentName(D.grades[0]) + (D.grades.length > 1 ? " to " + contentName(D.grades[D.grades.length - 1]) : "") : "";
    $("map-eyebrow").textContent = D.name + (span ? " · " + span : "");
    $("map-framework").value = String(at);
  }
  $("map-framework").innerHTML = ALL.map(function (one, at) { return '<option value="' + at + '">' + esc(one.short) + "</option>"; }).join("");
  $("map-frameworks").hidden = ALL.length < 2;
  $("map-framework").addEventListener("change", function (e) {
    pick(Number(e.target.value)); drawPanel(); drawFilters(); drawView(); drawFoot(); remember();
  });

  document.addEventListener("click", function (event) {
    if (event.target.id === "map-backdrop") { close(); return; }
    var gnode = event.target.closest && event.target.closest("[data-gnode]");
    if (gnode) { choose(gnode.getAttribute("data-gnode")); return; }
    var node = event.target.closest && event.target.closest("[data-node]");
    if (node) { open(node.getAttribute("data-node")); $("map-detail").scrollTop = 0; return; }
    var t = event.target.closest("button");
    if (!t) { return; }
    if (t.id === "map-close") { close(); return; }
    if (t.dataset.view !== undefined) { state.view = t.dataset.view; drawView(); remember(); return; }
    if (t.dataset.clear !== undefined) { state.chosen = null; drawGraph(); remember(); return; }
    if (t.dataset.grade !== undefined) { state.grade = t.dataset.grade; state.strand = "all"; drawFilters(); drawView(); drawFoot(); return; }
    if (t.dataset.strand !== undefined) { state.strand = t.dataset.strand; drawFilters(); drawView(); return; }
    if (t.dataset.std !== undefined) { open(t.dataset.std); $("map-detail").scrollTop = 0; return; }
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

  // The address can ask for a standard (#<framework-id>/<key>), the connections
  // (#connections or #connections/<framework-id>) or a chain (#connections/<framework-id>/<key>).
  function applyHash() {
    var target = parseHash(location.hash);
    pick(target.at);
    state.view = target.view;
    state.chosen = target.chosen;
    state.open = target.open;
    drawFilters(); drawView(); drawFoot(); drawPanel();
    if (state.view === "connections" && state.chosen) { reveal(state.chosen); }
  }
  window.addEventListener("hashchange", applyHash);
  applyHash();
  document.documentElement.dataset.map = "ready";
})();

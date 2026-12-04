// Pictures for a problem, drawn from the numbers a pack gives: a flat shape, a number line, a strip diagram, a shaded
// fraction and a table. (web/pages.js draws the box.) No one draws them by hand, so a picture cannot disagree with
// its problem. Each comes back as { html, wide }: a wide picture goes above the space to work in, a narrow one beside it.
// Runs in the page and under Node (for tests).
(function (root, factory) {
  var api = factory(root.KitCore || (typeof require === "function" ? require("./core.js") : null));
  if (typeof module === "object" && module.exports) { module.exports = api; }
  root.KitFigures = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function (Core) {
  "use strict";

  var INCH = 0.01125;   // inches on paper to one drawing unit, the same as the box: type 14 units high prints at about 11 points
  var CHAR = 9.1;       // how wide a digit or an ordinary letter of that type is, measured in the sheet's font (Lexend)
  var WIDE = 300;       // a picture wider than this goes above the work, not beside it
  // A fraction or a mixed number, with a sign if it has one: 3/4, 1 1/2, +1/4.
  var FRACTION = /^([+\-−]?)(?:(\d+) )?(\d+)\/(\d+)$/;

  function esc(text) {
    return String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function r(v) { return Math.round(v * 100) / 100; }
  function exact(text) { return Core.parseAnswer(String(text)); }
  function number(text) { return exact(text).toNumber(); }
  // How wide a run of plain type is. Nothing here can measure type, so this is a count by kind of letter, a little
  // on the wide side: room left over shows as a little more margin, and room too small would cut the words.
  function plainWide(text) {
    return String(text).split("").reduce(function (sum, c) {
      return sum + (/[ijl.,:;'| ]/.test(c) ? 4.4 : /[ftr\-()]/.test(c) ? 6.1 : /[mMW%]/.test(c) ? 13.9 : /[wA-Z]/.test(c) ? 11.5 :
        c.charCodeAt(0) > 0x2E7F ? 15 : CHAR);
    }, 0);
  }
  function wideOf(label) {
    var m = FRACTION.exec(label);
    if (!m) { return plainWide(label); }
    var lead = m[1] + (m[2] || "");
    return plainWide(lead) + (lead ? 3 : 0) + Math.max(m[3].length, m[4].length) * CHAR + 4;
  }
  // Half the height a label takes: a stacked fraction is two lines of type.
  function halfOf(label) { return FRACTION.test(label) ? 17 : 8; }

  // A drawing in progress: its parts, and the room they take, so the picture is cut to fit everything in it.
  // marked: the labels that hold the checked answer, on a key's picture. They are drawn to stand out.
  function Drawing(marked) {
    this.parts = []; this.marked = marked || {};
    this.left = Infinity; this.top = Infinity; this.right = -Infinity; this.bottom = -Infinity;
  }
  Drawing.prototype.room = function (x, y) {
    this.left = Math.min(this.left, x); this.right = Math.max(this.right, x);
    this.top = Math.min(this.top, y); this.bottom = Math.max(this.bottom, y);
    return this;
  };
  Drawing.prototype.line = function (css, x1, y1, x2, y2) {
    this.room(x1, y1).room(x2, y2);
    this.parts.push('<line class="' + css + '" x1="' + r(x1) + '" y1="' + r(y1) + '" x2="' + r(x2) + '" y2="' + r(y2) + '"/>');
  };
  Drawing.prototype.shape = function (css, corners) {
    var self = this;
    corners.forEach(function (c) { self.room(c[0], c[1]); });
    this.parts.push('<polygon class="' + css + '" points="' + corners.map(function (c) { return r(c[0]) + "," + r(c[1]); }).join(" ") + '"/>');
  };
  // A label centred on (x, y). A fraction is stacked, as it is written by hand. A name is plain, and ends at x.
  Drawing.prototype.text = function (label, x, y, name) {
    label = String(label);
    var m = name ? null : FRACTION.exec(label), wide = wideOf(label), half = halfOf(label), left = name ? x - wide : x - wide / 2;
    var mark = this.marked[label] ? " checked" : "";
    function css(names) { return (names + mark).trim() ? ' class="' + (names + mark).trim() + '"' : ""; }
    this.room(left, y - half).room(left + wide, y + half);
    if (!m) {
      this.parts.push("<text" + css(name ? "name" : "") + ' x="' + r(x) + '" y="' + r(y + 5) + '">' + esc(label) + "</text>");
      return;
    }
    var lead = m[1] + (m[2] || ""), stack = Math.max(m[3].length, m[4].length) * CHAR + 4;
    var middle = left + wide - stack / 2;
    if (lead) { this.parts.push("<text" + css("") + ' x="' + r(left + plainWide(lead) / 2) + '" y="' + r(y + 5) + '">' + esc(lead) + "</text>"); }
    this.parts.push("<text" + css("digit") + ' x="' + r(middle) + '" y="' + r(y - 4) + '">' + m[3] + "</text>" +
      "<line" + css("bar") + ' x1="' + r(middle - stack / 2) + '" y1="' + r(y + 1) + '" x2="' + r(middle + stack / 2) + '" y2="' + r(y + 1) + '"/>' +
      "<text" + css("digit") + ' x="' + r(middle) + '" y="' + r(y + 15) + '">' + m[4] + "</text>");
  };
  Drawing.prototype.done = function (kind, label) {
    var pad = 4, wide = this.right - this.left + 2 * pad, tall = this.bottom - this.top + 2 * pad;
    return { wide: wide > WIDE, html: '<svg class="figure figure-' + kind + '" viewBox="' +
      [r(this.left - pad), r(this.top - pad), r(wide), r(tall)].join(" ") + '" width="' + r(wide * INCH) +
      'in" role="img" aria-label="' + esc(label) + '">' + this.parts.join("") + "</svg>" };
  };

  // A flat shape: {shape: [[across, up], ...], grid, sides, dashed}. grid puts it on unit squares to count.
  // sides labels each side in turn from the first corner. dashed adds lines such as a height: [across, up, across, up, label].
  function shape(figure, rich, say) {
    var corners = figure.shape, dashed = figure.dashed || [], d = new Drawing(say.marked), i;
    var xs = corners.map(function (c) { return c[0]; }), ys = corners.map(function (c) { return c[1]; });
    dashed.forEach(function (l) { xs.push(l[0], l[2]); ys.push(l[1], l[3]); });
    var left = Math.min.apply(null, xs), right = Math.max.apply(null, xs), low = Math.min.apply(null, ys), high = Math.max.apply(null, ys);
    var unit = Math.min(40, 208 / Math.max(right - left, high - low));   // drawing units to one unit of the shape
    function X(x) { return (x - left) * unit; }
    function Y(y) { return (high - y) * unit; }
    if (figure.grid) {
      for (i = Math.floor(left); i <= Math.ceil(right); i++) { d.line("grid", X(i), Y(Math.floor(low)), X(i), Y(Math.ceil(high))); }
      for (i = Math.floor(low); i <= Math.ceil(high); i++) { d.line("grid", X(Math.floor(left)), Y(i), X(Math.ceil(right)), Y(i)); }
    }
    d.shape("outline", corners.map(function (c) { return [X(c[0]), Y(c[1])]; }));
    // A label beside the middle of the line from a to b: on its right as you walk it (side 1), or its left (-1).
    function beside(a, b, label, side) {
      label = say(label);
      if (label === "") { return; }
      var dx = b[0] - a[0], dy = b[1] - a[1], long = Math.sqrt(dx * dx + dy * dy) || 1;
      var nx = side * dy / long, ny = side * -dx / long;
      var away = 7 + Math.abs(nx) * wideOf(label) / 2 + Math.abs(ny) * halfOf(label);
      d.text(label, X((a[0] + b[0]) / 2) + nx * away, Y((a[1] + b[1]) / 2) - ny * away);
    }
    // Which way round the corners go decides which side of each line is outside the shape.
    var turn = 0;
    corners.forEach(function (a, n) { var b = corners[(n + 1) % corners.length]; turn += a[0] * b[1] - b[0] * a[1]; });
    (figure.sides || []).forEach(function (label, n) { beside(corners[n], corners[(n + 1) % corners.length], label, turn > 0 ? 1 : -1); });
    dashed.forEach(function (l) {
      d.line("dashed", X(l[0]), Y(l[1]), X(l[2]), Y(l[3]));
      beside([l[0], l[1]], [l[2], l[3]], l[4], 1);
    });
    var labels = (figure.sides || []).concat(dashed.map(function (l) { return l[4]; })).map(say).filter(Boolean);
    return d.done("shape", labels.length ? labels.join(", ") : corners.map(function (c) { return "(" + c[0] + ", " + c[1] + ")"; }).join(" "));
  }

  // A number line: {line: [start, end], step, labels, points, hops}. A tick at every step. labels lists the numbers to
  // print (the two ends when it is left out; "all" for every tick). points are dots, each a number or [number, name].
  // hops are arcs from one number to another: [from, to, label].
  function numberLine(figure, rich, say) {
    var from = exact(figure.line[0]), step = exact(figure.step === undefined ? 1 : figure.step);
    var start = from.toNumber(), span = number(figure.line[1]) - start, count = Math.round(span / step.toNumber());
    var long = Math.max(300, Math.min(500, count * 30)), d = new Drawing(say.marked), i;
    function X(value) { return r((number(value) - start) / span * long); }
    var decimal = /\./.test([figure.step, figure.line[0], figure.line[1]].join(" ")), labels = [];
    if (figure.labels === "all") {
      for (i = 0; i <= count; i++) { labels.push(Core.show(from.add(step.mul(i)), decimal ? "decimal" : "mixed")); }
    } else {
      labels = (figure.labels || figure.line).map(String);
    }
    var labelled = labels.map(X);
    d.line("axis", -18, 0, long + 18, 0);
    d.shape("arrow", [[-27, 0], [-17, -5], [-17, 5]]);
    d.shape("arrow", [[long + 27, 0], [long + 17, -5], [long + 17, 5]]);
    for (i = 0; i <= count; i++) {
      var x = r(i / count * long), major = labelled.indexOf(x) >= 0;
      d.line(major ? "tick major" : "tick", x, major ? -8 : -5, x, major ? 8 : 5);
    }
    labels.forEach(function (label) { d.text(label, X(label), 14 + halfOf(label)); });
    var foot = -4;   // where a hop stands on the line
    var hops = (figure.hops || []).map(function (hop) {
      var a = X(hop[0]), b = X(hop[1]);
      return { a: a, b: b, label: say(hop[2]), rise: Math.min(40, 12 + Math.abs(b - a) * 0.3) };
    });
    (figure.points || []).forEach(function (point) {
      var named = Array.isArray(point), at = X(named ? point[0] : point), name = named ? say(point[1]) : "";
      d.room(at - 5, -5).room(at + 5, 5);
      d.parts.push('<circle class="point" cx="' + at + '" cy="0" r="5"/>');
      if (name === "") { return; }
      // A name goes straight above its dot. A hop that starts or lands there would run through it, so the name moves
      // to the side the hop is not on; between two hops it goes above them both.
      var half = halfOf(name), aside = 8 + wideOf(name) / 2, rises = { "-1": 0, "1": 0 };
      hops.forEach(function (hop) {
        var other = hop.a === at ? hop.b : hop.b === at ? hop.a : at;
        if (other !== at) { rises[other > at ? 1 : -1] = Math.max(rises[other > at ? 1 : -1], hop.rise); }
      });
      if (rises[1] && rises[-1]) { d.text(name, at, foot - Math.max(rises[1], rises[-1]) - 6 - half); }
      else { d.text(name, at + (rises[1] ? -aside : rises[-1] ? aside : 0), -11 - half); }
    });
    hops.forEach(function (hop) {
      var a = hop.a, b = hop.b, middle = (a + b) / 2, rise = hop.rise;
      d.room(a, foot - rise).room(b, foot);
      d.parts.push('<path class="hop" d="M ' + a + " " + foot + " Q " + r(middle) + " " + r(foot - 2 * rise) + " " + b + " " + foot + '"/>');
      // The arrowhead points the way the arc comes down.
      var dx = b - middle, dy = 2 * rise, slant = Math.sqrt(dx * dx + dy * dy), ux = dx / slant, uy = dy / slant;
      d.shape("hop-head", [[b, foot], [b - ux * 9 - uy * 4.5, foot - uy * 9 + ux * 4.5], [b - ux * 9 + uy * 4.5, foot - uy * 9 - ux * 4.5]]);
      if (hop.label !== "") { d.text(hop.label, middle, foot - rise - 6 - halfOf(hop.label)); }
    });
    return d.done("line", figure.line[0] + " – " + figure.line[1]);
  }

  // A strip diagram (a tape diagram): {strip: [{name, parts: [[size, label], ...], total}, ...]}. A part is drawn as long
  // as its size, and every row to one scale, so rows can be compared. total is written over a bracket above its row.
  function strip(figure, rich, say) {
    var rows = figure.strip, d = new Drawing(say.marked), y = 0, high = 38;
    function size(row) { return row.parts.reduce(function (sum, part) { return sum + Number(part[0]); }, 0); }
    var scale = 400 / Math.max.apply(null, rows.map(size));
    rows.forEach(function (row) {
      var x = 0, total = say(row.total), name = say(row.name);
      if (total) { y += 2 * halfOf(total) + 18; }
      row.parts.forEach(function (part) {
        var wide = Number(part[0]) * scale;
        d.parts.push('<rect class="part" x="' + r(x) + '" y="' + r(y) + '" width="' + r(wide) + '" height="' + high + '"/>');
        d.text(say(part[1]), x + wide / 2, y + high / 2);
        x += wide;
      });
      d.room(0, y).room(x, y + high);
      if (name) { d.text(name, -10, y + high / 2, true); }
      if (total) {
        d.parts.push('<path class="total" d="M 0 ' + r(y - 5) + " v -7 H " + r(x) + ' v 7"/>');
        d.text(total, x / 2, y - 18 - halfOf(total));
      }
      y += high + 14;
    });
    return d.done("strip", rows.map(function (row) {
      return (say(row.name) ? say(row.name) + ": " : "") + row.parts.map(function (part) { return say(part[1]); }).join(" | ");
    }).join("; "));
  }

  // A shaded fraction: {shaded: "3/5", as: "bar" | "circle"}, or a list of fractions, one under the other on wholes of
  // one size. Each whole is cut into equal parts; a fraction more than 1 runs on into more wholes. "0/8" shades nothing.
  function shaded(figure) {
    var list = [].concat(figure.shaded).map(function (text) {
      var m = /^(\d+)\/(\d+)$/.exec(text), on = Number(m[1]), parts = Number(m[2]);
      return { on: on, parts: parts, wholes: Math.max(1, Math.ceil(on / parts)) };
    });
    var most = Math.max.apply(null, list.map(function (v) { return v.wholes; })), circle = figure.as === "circle", gap = 14, d = new Drawing();
    var whole = circle ? 96 : Math.min(240, (440 - gap * (most - 1)) / most), high = circle ? 96 : 36;
    list.forEach(function (v, row) {
      var y = row * (high + 16), radius = whole / 2;
      function rim(x, part) {
        var angle = part / v.parts * 2 * Math.PI;
        return r(x + radius + radius * Math.sin(angle)) + " " + r(y + radius - radius * Math.cos(angle));
      }
      for (var w = 0; w < v.wholes; w++) {
        for (var p = 0; p < v.parts; p++) {
          var css = "part" + (w * v.parts + p < v.on ? " on" : ""), x = w * (whole + gap);
          if (!circle) {
            d.parts.push('<rect class="' + css + '" x="' + r(x + p * whole / v.parts) + '" y="' + y + '" width="' + r(whole / v.parts) + '" height="' + high + '"/>');
          } else if (v.parts === 1) {
            d.parts.push('<circle class="' + css + '" cx="' + r(x + radius) + '" cy="' + r(y + radius) + '" r="' + radius + '"/>');
          } else {
            d.parts.push('<path class="' + css + '" d="M ' + r(x + radius) + " " + r(y + radius) + " L " + rim(x, p) +
              " A " + radius + " " + radius + " 0 0 1 " + rim(x, p + 1) + ' Z"/>');
          }
        }
      }
      d.room(0, y).room(v.wholes * (whole + gap) - gap, y + high);
    });
    return d.done("shaded", [].concat(figure.shaded).join(", "));
  }

  // A table: {table: [[cell, ...], ...], headers: "left" | "top"}. Its names are the first cell of each row, or the top
  // row. "" leaves a cell empty to fill in. rich typesets a cell's math (the worksheet passes its own).
  function table(figure, rich, say) {
    var top = figure.headers === "top";
    var rows = figure.table.map(function (row, i) {
      return "<tr>" + row.map(function (cell, j) {
        var tag = (top ? i === 0 : j === 0) ? "th" : "td", words = say(cell);
        return "<" + tag + (words === "" ? ' class="blank"' : say.marked[words] ? ' class="checked"' : "") + ">" + rich(words) + "</" + tag + ">";
      }).join("") + "</tr>";
    }).join("");
    return { wide: true, html: '<table class="figure figure-table">' + rows + "</table>" };
  }

  var DRAW = { shape: shape, line: numberLine, strip: strip, shaded: shaded, table: table };
  var KINDS = Object.keys(DRAW);

  // The picture a figure asks for, or null when it asks for none of these. languages: the one or two the sheet is in.
  // A label given in each language, as {en: "cups", es: "tazas"}, prints in the sheet's own, or in both with a stroke between.
  // answer: on a key, the checked answer as the key prints it. It goes wherever a label has {}, and that label is marked.
  function draw(figure, rich, languages, answer) {
    function say(label) {
      if (label === undefined || label === null) { return ""; }
      var words = typeof label !== "object" ? String(label) :
        (languages || Object.keys(label)).map(function (l) { return label[l]; }).filter(Boolean).join(" / ");
      if (answer === undefined || words.indexOf("{}") < 0) { return words; }
      words = words.split("{}").join(answer);
      say.marked[words] = true;
      return words;
    }
    say.marked = {};
    for (var i = 0; i < KINDS.length; i++) {
      if (figure && figure[KINDS[i]] !== undefined) { return DRAW[KINDS[i]](figure, rich || esc, say); }
    }
    return null;
  }

  // The styles for these pictures, each line scoped to the sheet by web/pages.js.
  var CSS = [
    ".figure { display: block; height: auto; max-width: 100%; }",
    ".figure line, .figure polygon, .figure path, .figure rect, .figure circle { stroke: var(--ink); stroke-width: 1.6; fill: none;",
    "  stroke-linejoin: round; stroke-linecap: round; }",
    ".figure text { fill: var(--ink); font: 600 14px var(--body); text-anchor: middle; }",
    ".figure text.digit { font-size: 13px; }",
    ".figure text.name { text-anchor: end; }",
    ".figure .bar { stroke-width: 1.2; }",
    ".figure text.checked { fill: var(--accent); }",
    ".figure .bar.checked { stroke: var(--accent); }",
    ".figure .grid { stroke: var(--grid-strong); stroke-width: 1; }",
    ".figure .outline { fill: var(--accent); fill-opacity: .13; }",
    ".figure .dashed { stroke-width: 1.3; stroke-dasharray: 4 4; }",
    ".figure .tick { stroke-width: 1.3; }",
    ".figure .arrow { fill: var(--ink); stroke-width: 1; }",
    ".figure .point { fill: var(--accent); stroke: var(--accent); }",
    ".figure .hop { stroke: var(--accent); }",
    ".figure .hop-head { fill: var(--accent); stroke: var(--accent); stroke-width: 1; }",
    ".figure .part { fill: #FFFFFF; }",
    ".figure-strip .part { fill: color-mix(in srgb, var(--accent) 11%, #FFFFFF); }",
    ".figure .part.on { fill: color-mix(in srgb, var(--accent) 38%, #FFFFFF); }",
    ".figure .total { stroke-width: 1.3; }",
    "table.figure { border-collapse: collapse; align-self: flex-start; }",
    "table.figure th, table.figure td { border: 1.5px solid var(--ink); padding: .04in .14in; min-width: .55in; height: .34in; text-align: center; }",
    "table.figure th { background: var(--tint); font-weight: 600; }",
    "table.figure .checked { color: var(--accent); font-weight: 600; }"
  ];

  return { draw: draw, KINDS: KINDS, CSS: CSS };
});

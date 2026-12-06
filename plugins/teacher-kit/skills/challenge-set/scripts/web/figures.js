// Pictures for a problem, drawn from the numbers a pack gives: a flat shape, a number line, a strip diagram, a shaded
// fraction and a table; and the pictures of the early years: objects to count, a ten frame, base-ten blocks, a number
// bond, tally marks, a pictograph, a clock, money and a ruler; pictures a child answers on, by marking things,
// joining two rows or carrying a pattern on; a scene, where things and geometry are set down wherever the pack
// says; a spinner; graphs drawn from data: a bar graph, a line plot, a circle graph, a box plot, a plane with
// axes and a chart of numbers; a protractor; and solids drawn from their measurements. piece() draws one thing to print and cut out. (web/pages.js draws the box.) No one draws them by hand,
// so a picture cannot disagree with its problem. Each comes back as { html, wide }: a wide picture goes above the
// space to work in, a narrow one beside it.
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
  function r(v) { return Math.round(v * 100) / 100 + 0; }   // + 0: a rounded -0 prints as 0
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
  Drawing.prototype.rect = function (css, x, y, wide, high, round) {
    this.room(x, y).room(x + wide, y + high);
    this.parts.push('<rect class="' + css + '" x="' + r(x) + '" y="' + r(y) + '" width="' + r(wide) + '" height="' + r(high) + '"' +
      (round ? ' rx="' + round + '"' : "") + "/>");
  };
  Drawing.prototype.circle = function (css, x, y, radius) {
    this.room(x - radius, y - radius).room(x + radius, y + radius);
    this.parts.push('<circle class="' + css + '" cx="' + r(x) + '" cy="' + r(y) + '" r="' + r(radius) + '"/>');
  };
  // Small type centred on (x, y): the numbers round a clock and along a ruler, and the value on a coin.
  Drawing.prototype.small = function (label, x, y) {
    var half = plainWide(label) * 6 / 14;
    this.room(x - half, y - 7).room(x + half, y + 7);
    this.parts.push('<text class="small" x="' + r(x) + '" y="' + r(y + 4.5) + '">' + esc(label) + "</text>");
  };
  // A label turned to read up the page, centred on (x, y): the name of a scale, beside it.
  Drawing.prototype.turned = function (label, x, y) {
    var half = plainWide(label) / 2;
    this.room(x - 8, y - half).room(x + 8, y + half);
    this.parts.push('<text transform="rotate(-90 ' + r(x) + " " + r(y) + ')" x="' + r(x) + '" y="' + r(y + 5) + '">' + esc(label) + "</text>");
  };
  // A cross over something centred on (x, y): crossed out, as in taking away.
  Drawing.prototype.cross = function (x, y, reach) {
    this.line("cross", x - reach, y - reach, x + reach, y + reach);
    this.line("cross", x - reach, y + reach, x + reach, y - reach);
  };
  // A numeral large enough to read across a table, centred on (x, y): on a number card, or as a thing to pick.
  Drawing.prototype.numeral = function (label, x, y) {
    var half = String(label).length * 12.5;
    this.room(x - half, y - 19).room(x + half, y + 19);
    this.parts.push('<text class="numeral" x="' + r(x) + '" y="' + r(y + 14.5) + '">' + esc(label) + "</text>");
  };
  // Another drawing set down inside this one, its middle on (x, y): a group to count as one of the things to pick.
  Drawing.prototype.inset = function (inner, x, y) {
    var b = inner.box;
    this.room(x - b[2] / 2, y - b[3] / 2).room(x + b[2] / 2, y + b[3] / 2);
    this.parts.push('<g transform="translate(' + r(x - b[0] - b[2] / 2) + " " + r(y - b[1] - b[3] / 2) + ')">' + inner.parts + "</g>");
  };
  // box and parts: where the drawing lies and what is in it, for a picture that holds this one.
  Drawing.prototype.done = function (kind, label) {
    var pad = 4, wide = this.right - this.left + 2 * pad, tall = this.bottom - this.top + 2 * pad;
    return { wide: wide > WIDE, box: [this.left - pad, this.top - pad, wide, tall], parts: this.parts.join(""),
      html: '<svg class="figure figure-' + kind + '" viewBox="' +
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

  // A number line: {line: [start, end], step, labels, points, hops, shade}. A tick at every step. labels lists the numbers to
  // print (the two ends when it is left out; "all" for every tick). points are dots, each a number or [number, name].
  // hops are arcs from one number to another: [from, to, label]. shade is parts drawn heavy: a ray [number, "left" or
  // "right"] or a stretch [from, to], each end "open" or "closed".
  function numberLine(figure, rich, say) {
    var from = exact(figure.line[0]), step = exact(figure.step === undefined ? 1 : figure.step);
    var start = from.toNumber(), span = number(figure.line[1]) - start, count = Math.round(span / step.toNumber());
    var long = Math.max(300, Math.min(500, count * 30)), d = new Drawing(say.marked), i;
    function X(value) { return r((number(value) - start) / span * long); }
    // Each label with where it stands. A label is printed from its number and never read back as one: 10,000 is
    // printed with a comma, which is not how a number is written in a pack.
    var decimal = /\./.test([figure.step, figure.line[0], figure.line[1]].join(" ")), labels = [], labelled = [];
    if (figure.labels === "all") {
      for (i = 0; i <= count; i++) {
        labels.push(Core.show(from.add(step.mul(i)), decimal ? "decimal" : "mixed"));
        labelled.push(X(from.add(step.mul(i))));
      }
    } else {
      labels = (figure.labels || figure.line).map(String);
      labelled = labels.map(X);
    }
    d.line("axis", -18, 0, long + 18, 0);
    d.shape("arrow", [[-27, 0], [-17, -5], [-17, 5]]);
    d.shape("arrow", [[long + 27, 0], [long + 17, -5], [long + 17, 5]]);
    for (i = 0; i <= count; i++) {
      var x = r(i / count * long), major = labelled.indexOf(x) >= 0;
      d.line(major ? "tick major" : "tick", x, major ? -8 : -5, x, major ? 8 : 5);
    }
    labels.forEach(function (label, n) { d.text(label, labelled[n], 14 + halfOf(label)); });
    // Parts of the line drawn heavy, as for an inequality. A ray runs on to the arrowhead at its end of the line. An
    // end that is not part of it is a hollow dot.
    (figure.shade || []).forEach(function (part) {
      var ray = part[1] === "left" || part[1] === "right", a = X(part[0]), b = ray ? (part[1] === "left" ? -18 : long + 18) : X(part[1]);
      d.line("heavy", a, 0, b, 0);
      if (ray) { d.shape("arrow heavy-head", part[1] === "left" ? [[-27, 0], [-17, -5], [-17, 5]] : [[long + 27, 0], [long + 17, -5], [long + 17, 5]]); }
      (ray ? [a] : [a, b]).forEach(function (x, n) { d.circle("end" + (part[2 + n] === "open" ? " open" : ""), x, 0, 5.5); });
    });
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

  /* ---------- the pictures of the early years ---------- */

  function sum(numbers) { return numbers.reduce(function (total, n) { return total + n; }, 0); }

  // The things a picture can count with, sort and match. as names one: "circle", "red circle", "big blue fish".
  // Flat shapes and solids first, then small pictures of real things, each drawn from a few shapes of our own.
  // Every one fits a square 22 units across, so a row of ten sits beside the work.
  var COLOURS = { red: "#E5484D", orange: "#F5893A", yellow: "#F7D046", green: "#4CAF6A", blue: "#3F88E0", purple: "#8B62D4",
    pink: "#F48BB8", brown: "#A0714F", gray: "#A3A9AE", black: "#30343A", white: "#FFFFFF" };
  var SIZES = { small: 0.62, big: 1.5 };
  function around(count, reach, turn) {
    var corners = [];
    for (var i = 0; i < count; i++) {
      var angle = (turn || 0) + i * 2 * Math.PI / count;
      corners.push([reach * Math.sin(angle), -reach * Math.cos(angle)]);
    }
    return corners;
  }
  var STAR = around(10, 1).map(function (c, i) { var reach = i % 2 ? 4.6 : 10.5; return [c[0] * reach, c[1] * reach + 0.8]; });
  // A flat shape with corners, around (0, 0).
  var CORNERS = {
    triangle: [[0, -9], [10, 8], [-10, 8]], diamond: [[0, -11], [8, 0], [0, 11], [-8, 0]], trapezoid: [[-6, -7], [6, -7], [11, 7], [-11, 7]],
    pentagon: around(5, 10.5).map(function (c) { return [c[0], c[1] + 0.8]; }), hexagon: around(6, 10.5, Math.PI / 6),
    octagon: around(8, 10.5, Math.PI / 8), star: STAR
  };
  var HEART = "M 0 9 C -14 -1 -7 -13 0 -4.5 C 7 -13 14 -1 0 9 Z";
  // A picture is a list of parts around (0, 0), back to front. A part is [class, path], [class, x, y, radius] for a
  // circle or [class, x, y, across, up] for an oval. m takes the thing's colour, l a lighter and h a darker shade of
  // it, w is white, k is ink, and s is a line. A part with a colour of its own, "m c-green", keeps it whatever the
  // thing's colour. A path uses only M, L, C, Q and Z, so that every number in it is an x or a y in turn.
  var PICTURES = {
    sphere: ["blue", ["m", 0, 0, 10], ["s", "M -10 0 C -10 4.6 10 4.6 10 0"], ["s dash", "M -10 0 C -10 -4.6 10 -4.6 10 0"]],
    cube: ["blue", ["m", "M -9 -4 L 5 -4 L 5 10 L -9 10 Z"], ["l", "M -9 -4 L -4 -9 L 10 -9 L 5 -4 Z"], ["h", "M 5 -4 L 10 -9 L 10 5 L 5 10 Z"]],
    cone: ["blue", ["m", "M 0 -10 L 9 6 C 9 10.6 -9 10.6 -9 6 Z"], ["s dash", "M -9 6 C -9 2.6 9 2.6 9 6"]],
    cylinder: ["blue", ["m", "M -8 -6 L -8 6 C -8 10.6 8 10.6 8 6 L 8 -6 Z"], ["l", 0, -6, 8, 3.6]],
    apple: ["red", ["m", "M 0 -4 C -3 -7 -10 -6 -10 1 C -10 7 -5 11 0 9 C 5 11 10 7 10 1 C 10 -6 3 -7 0 -4 Z"],
      ["s", "M 0 -4 C 0 -7 1 -9 3 -10.5"], ["m c-green", "M 3 -8 C 5 -11 9 -10.5 9.5 -8.5 C 7.5 -6 4.5 -6 3 -8 Z"]],
    banana: ["yellow", ["m", "M -9.5 -6.5 C -8 4 1 10.5 10 6 C 10.8 5 10.3 3.6 9 3.8 C 3 5 -3 0 -5.8 -7.5 C -6.6 -9.3 -9.6 -8.8 -9.5 -6.5 Z"]],
    ball: ["blue", ["m", 0, 0, 10], ["s", "M -7 -7 C -2.5 -3 -2.5 3 -7 7"], ["s", "M 7 -7 C 2.5 -3 2.5 3 7 7"]],
    balloon: ["red", ["s", "M 0 8.4 C -3 9.2 3 10.2 0 11"], ["m", "M 0 5.6 L -1.9 8.4 L 1.9 8.4 Z"], ["m", 0, -2.6, 7.6, 8.4]],
    fish: ["orange", ["m", "M 4 0 L 11 -6 L 11 6 Z"], ["m", -2.5, 0, 8.5, 5.8], ["k", -6.6, -1.4, 1.1], ["s", "M -3 -3.4 C -1.4 -1.2 -1.4 1.2 -3 3.4"]],
    cat: ["orange", ["m", "M -9.3 -1 L -8.2 -10.5 L -1.6 -6 Z"], ["m", "M 9.3 -1 L 8.2 -10.5 L 1.6 -6 Z"], ["m", 0, 1.5, 9.8, 8],
      ["k", -3.7, 0.2, 1.1], ["k", 3.7, 0.2, 1.1], ["k", "M -1.3 3.2 L 1.3 3.2 L 0 4.7 Z"],
      ["s", "M -4.8 4.4 L -10.5 3.4"], ["s", "M -4.8 5.8 L -10.5 6.8"], ["s", "M 4.8 4.4 L 10.5 3.4"], ["s", "M 4.8 5.8 L 10.5 6.8"]],
    dog: ["brown", ["m", 0, 0.5, 7.8, 8.6], ["h", "M -6.4 -6.6 C -11.6 -7 -11.4 3 -8.4 4.4 C -6 2.6 -5.6 -2.6 -6.4 -6.6 Z"],
      ["h", "M 6.4 -6.6 C 11.6 -7 11.4 3 8.4 4.4 C 6 2.6 5.6 -2.6 6.4 -6.6 Z"], ["k", -2.9, -1.4, 1.1], ["k", 2.9, -1.4, 1.1],
      ["k", 0, 2.6, 2, 1.5], ["s", "M -2.6 5.4 C -1 6.9 1 6.9 2.6 5.4"]],
    bear: ["brown", ["m", -7, -6.6, 3.6], ["m", 7, -6.6, 3.6], ["m", 0, 1.4, 9.2], ["w", 0, 4.6, 4.2, 3.2], ["k", 0, 3.5, 1.7, 1.2],
      ["k", -3.6, -0.6, 1.1], ["k", 3.6, -0.6, 1.1]],
    frog: ["green", ["m", -5, -5, 3.8], ["m", 5, -5, 3.8], ["m", 0, 2.6, 10.2, 7.6], ["k", -5, -5.2, 1.4], ["k", 5, -5.2, 1.4],
      ["s", "M -6 4 C -2 7.6 2 7.6 6 4"]],
    duck: ["yellow", ["m c-orange", -8.6, -3.4, 2.6, 1.5], ["m", 1.6, 4, 9, 6.2], ["m", -3.4, -4.8, 5], ["k", -4.6, -5.8, 0.95],
      ["s", "M 0 3.4 C 3 1.2 7 2.2 7.2 5 C 4.2 6.8 1 6.2 0 3.4 Z"]],
    bug: ["red", ["k", "M -5.4 -4.6 C -4.4 -10.6 4.4 -10.6 5.4 -4.6 Z"], ["m", 0, 2, 8.6], ["s", "M 0 -6.6 L 0 10.6"],
      ["k", -4, -0.6, 1.5], ["k", 4, -0.6, 1.5], ["k", -3.6, 5, 1.5], ["k", 3.6, 5, 1.5]],
    butterfly: ["purple", ["m", -5.4, -3.6, 5, 5.6], ["m", 5.4, -3.6, 5, 5.6], ["m", -4.4, 5.2, 3.9, 4], ["m", 4.4, 5.2, 3.9, 4],
      ["s", "M 0 -6 C -1 -9 -3 -10.4 -4.4 -10.4"], ["s", "M 0 -6 C 1 -9 3 -10.4 4.4 -10.4"], ["k", 0, 0.4, 1.1, 6.8]],
    car: ["red", ["m", "M -11 5 L -11 0 C -11 -1.2 -10 -2 -9 -2 L -6.4 -2 L -3.4 -7.4 L 4 -7.4 L 7 -2 L 9.6 -2 C 10.6 -2 11 -1 11 0 L 11 5 Z"],
      ["w", "M -4.2 -2 L -2.2 -5.6 L 3 -5.6 L 5 -2 Z"], ["k", -6, 5.4, 3.1], ["k", 6, 5.4, 3.1], ["w", -6, 5.4, 1.1], ["w", 6, 5.4, 1.1]],
    boat: ["blue", ["s", "M 0 3 L 0 -10.6"], ["w", "M 1.2 -9.6 L 8.6 1 L 1.2 1 Z"], ["w", "M -1.2 -6.6 L -7 1 L -1.2 1 Z"],
      ["m", "M -10.6 3.4 L 10.6 3.4 L 7 9.6 L -7 9.6 Z"]],
    house: ["yellow", ["m", "M -8 -1 L 8 -1 L 8 10.4 L -8 10.4 Z"], ["m c-red", "M -11 -1 L 0 -10.6 L 11 -1 Z"],
      ["m c-brown", "M -2.2 10.4 L -2.2 3.4 L 2.2 3.4 L 2.2 10.4 Z"]],
    tree: ["green", ["m c-brown", "M -2 10.6 L -2 3 L 2 3 L 2 10.6 Z"], ["m", 0, -2.8, 8.2]],
    flower: ["pink", ["m", 0, -6.2, 4], ["m", 5.9, -1.9, 4], ["m", 3.6, 5, 4], ["m", -3.6, 5, 4], ["m", -5.9, -1.9, 4], ["m c-yellow", 0, 0, 3.4]],
    leaf: ["green", ["m", "M -9.6 9 C -11 -2 -2 -10.6 9.6 -9.6 C 10.6 2 2 11 -9.6 9 Z"], ["s", "M -9.6 9 L 5 -5"]],
    sun: ["yellow", ["m", 0, 0, 6.2]].concat(around(8, 1).map(function (c) {
      return ["s", "M " + r(c[0] * 8.2) + " " + r(c[1] * 8.2) + " L " + r(c[0] * 11) + " " + r(c[1] * 11)];
    })),
    moon: ["yellow", ["m", "M 4 -10.4 C -5.6 -10.4 -10 -4 -10 0 C -10 4 -5.6 10.4 4 10.4 C -1.6 6.4 -3.6 3 -3.6 0 C -3.6 -3 -1.6 -6.4 4 -10.4 Z"]],
    cup: ["blue", ["s", "M 5 -3 C 10.6 -3 10.6 4.4 4.3 4.4"], ["m", "M -7.6 -6.4 L 5.4 -6.4 L 3.8 8.4 L -6 8.4 Z"]],
    cookie: ["brown", ["l", 0, 0, 10], ["k", -4, -3.6, 1.4], ["k", 3, -5, 1.4], ["k", 4.6, 1.6, 1.4], ["k", -1, 1.4, 1.4], ["k", -4.6, 5, 1.4], ["k", 1.6, 6.4, 1.4]]
  };
  var THINGS = ["circle", "square", "rectangle", "oval", "heart"].concat(Object.keys(CORNERS), Object.keys(PICTURES));

  // What as asks for: {kind, colour, scale}. The words can come in any order the pack checker lets through:
  // a size, a colour, then the thing.
  function named(as) {
    var words = String(as || "circle").split(" "), out = { kind: words[words.length - 1], colour: "", scale: 1 };
    words.slice(0, -1).forEach(function (word) {
      if (COLOURS[word]) { out.colour = word; }
      if (SIZES[word]) { out.scale = SIZES[word]; }
    });
    return out;
  }
  function has(table, key) { return Object.prototype.hasOwnProperty.call(table, key); }

  // A pack can draw a thing of its own, as [things.candle]: main, the colour it has when as names none, and parts,
  // written like the kit's own but in words. What a part is filled with, and the class the pictures above use for it:
  var PAINT = { main: "m", light: "l", dark: "h", white: "w", ink: "k", line: "s", dashed: "s dash" };
  var PART_STYLE = { soft: "soft", thin: "thin" };
  var HEX_PAINT = /^#[0-9A-Fa-f]{6}$/;
  // "green" keeps that colour whatever the thing's colour, and "light green" and "dark green" are shades of it.
  // An optional leading "soft" removes the outline (and hides in outline colouring mode), "thin" draws a finer stroke,
  // and a #RRGGBB hex colour gives a fixed fill without inline styles.
  function paint(word) {
    var tokens = String(word).trim().split(" "), style = "";
    if (tokens.length > 1 && has(PART_STYLE, tokens[0])) { style = " " + PART_STYLE[tokens.shift()]; }
    var rest = tokens.join(" ");
    if (HEX_PAINT.test(rest)) { return { cls: "hx" + style, hex: rest }; }
    if (has(PAINT, rest)) { return { cls: PAINT[rest] + style, hex: "" }; }
    var words = rest.split(" "), colour = words.pop(), shade = words.length ? words[0] : "main";
    var base = has(COLOURS, colour) && words.length < 2 && /^(main|light|dark)$/.test(shade) ? PAINT[shade] + " c-" + colour : "m";
    return { cls: base + style, hex: "" };
  }
  // Where a thing grows when a picture asks for it taller or longer: from one y to another (tall), or one x to
  // another (long). All the growing happens there, and what lies beyond keeps its shape: a taller tree has a longer
  // trunk under the same crown. A thing that names no such part is stretched whole.
  var GROWS = { tree: { tall: [3, 10.6] }, house: { tall: [-1, 10.4] }, cylinder: { tall: [-6, 6] } };
  var FLAT = { circle: [9, 9], square: [8, 8], rectangle: [11, 7], oval: [11, 7.5], heart: [10, 9] };
  // How far a picture's parts reach each way, as [[left, right], [top, bottom]]. A curve is walked along, because
  // the points that pull it lie outside it.
  function reachOf(parts) {
    var reach = [[Infinity, -Infinity], [Infinity, -Infinity]];
    function room(x, y) {
      reach[0] = [Math.min(reach[0][0], x), Math.max(reach[0][1], x)];
      reach[1] = [Math.min(reach[1][0], y), Math.max(reach[1][1], y)];
    }
    parts.slice(1).forEach(function (p) {
      if (typeof p[1] !== "string") {
        var up = p.length === 4 ? p[3] : p[4];
        room(p[1] - p[3], p[2] - up);
        return room(p[1] + p[3], p[2] + up);
      }
      var tokens = p[1].match(/[MLCQZ]|-?\d+(\.\d+)?/g) || [], at = [0, 0], i = 0, command = "M";
      while (i < tokens.length) {
        if (/[MLCQZ]/.test(tokens[i])) { command = tokens[i++]; }
        if (command === "Z") { continue; }
        var count = command === "C" ? 3 : command === "Q" ? 2 : 1, points = [at];
        for (var n = 0; n < count; n++) { points.push([Number(tokens[i++]) || 0, Number(tokens[i++]) || 0]); }
        for (var step = 1; step <= 12; step++) {
          var t = step / 12, u = 1 - t;
          var weights = count === 3 ? [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t] : count === 2 ? [u * u, 2 * u * t, t * t] : [u, t];
          room(sum(weights.map(function (w, k) { return w * points[k][0]; })), sum(weights.map(function (w, k) { return w * points[k][1]; })));
        }
        at = points[count];
      }
    });
    return reach;
  }
  // The things the pack on the page draws itself, each kept as the kit keeps its own. Whatever a pack gives, only
  // shapes come of it: a word that is not one of the fills is the thing's colour, and a path keeps only what a
  // path is made of.
  var mine = {}, reaches = {};
  var DATA_IMAGE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
  var STAMP_LIMIT = 490000;   // ~350 KB raw image as base64
  function dataImage(value) {
    return typeof value === "string" && value.length <= STAMP_LIMIT && DATA_IMAGE.test(value) ? value : "";
  }
  function band(given) {
    return Array.isArray(given) && given.length === 2 && isFinite(given[0]) && isFinite(given[1]) && Number(given[0]) < Number(given[1]) ?
      [Number(given[0]), Number(given[1])] : undefined;
  }
  function own(things) {
    mine = {};
    Object.keys(things || {}).forEach(function (name) {
      var given = things[name] || {};
      var rawParts = Array.isArray(given.parts) && given.parts.length ? given.parts : null;
      var parts = rawParts ? [has(COLOURS, String(given.main)) ? given.main : "gray"].concat(rawParts.map(function (part) {
        part = [].concat(part);
        return [paint(part[0])].concat(typeof part[1] === "string" ? [part[1].replace(/[^MLCQZ0-9.\- ]/g, "")] :
          part.slice(1, 5).map(function (n) { return Number(n) || 0; }));
      })) : null;
      var image = dataImage(given.image), outline = image ? dataImage(given.outline) : "";
      mine[name] = { parts: parts, image: image, outline: outline,
        grows: { tall: band(given.tall), long: band(given.long) },
        reach: parts ? reachOf(parts) : [[-10.5, 10.5], [-10.5, 10.5]] };
    });
  }
  function partsOf(kind) { return has(mine, kind) ? mine[kind].parts : has(PICTURES, kind) ? PICTURES[kind] : null; }
  function reachFor(kind) {
    if (has(mine, kind)) { return mine[kind].reach; }
    if (!has(reaches, kind)) {
      var flat = has(FLAT, kind) ? FLAT[kind] : FLAT.circle, corners = has(CORNERS, kind) ? CORNERS[kind] : null;
      reaches[kind] = has(PICTURES, kind) ? reachOf(PICTURES[kind]) : corners ? [0, 1].map(function (way) {
        var all = corners.map(function (c) { return c[way]; });
        return [Math.min.apply(null, all), Math.max.apply(null, all)];
      }) : [[-flat[0], flat[0]], [-flat[1], flat[1]]];
    }
    return reaches[kind];
  }
  // Where a measure of a thing, from -11 to 11 one way, lands when the thing is drawn times as long that way: reach
  // is how far it goes that way, and grows the part of it that takes the growing (all of it, when it names none).
  // by: how many times as long a round part becomes. more: how much longer the whole thing is.
  function grown(times, reach, grows) {
    var more = (reach[1] - reach[0]) * (times - 1), from = grows ? grows[0] : reach[0], to = grows ? grows[1] : reach[1];
    var k = (to - from + more) / (to - from);
    var at = times === 1 ? function (v) { return v; } :
      function (v) { return v >= to ? v + more / 2 : v <= from ? v - more / 2 : to + more / 2 - (to - v) * k; };
    at.by = times === 1 || grows ? 1 : k;
    at.more = times === 1 ? 0 : more;
    return at;
  }
  // how: {tall, long} draws it that many times as tall or as long, and plain with no colour, to be coloured in.
  function ways(kind, how) {
    var grows = (has(mine, kind) ? mine[kind].grows : has(GROWS, kind) ? GROWS[kind] : null) || {}, reach = reachFor(kind);
    return [grown((how && how.long) || 1, reach[0], grows.long), grown((how && how.tall) || 1, reach[1], grows.tall)];
  }
  // A path drawn around (0, 0), each x and each y in it put where it belongs on the page.
  function pathAt(path, px, py) {
    var across = false;
    return path.replace(/-?\d+(\.\d+)?/g, function (n) { across = !across; return r(across ? px(Number(n)) : py(Number(n))); });
  }
  // Draw one thing centred on (x, y). size: draw it at this scale whatever as says (a chart keeps its rows even).
  // how.colour draws it in that colour, whatever colour it is named with: the key's, for a thing to colour in.
  function thing(d, as, x, y, size, how) {
    var it = named(as), s = size || it.scale, kind = it.kind, custom = has(mine, kind) ? mine[kind] : null;
    var parts = partsOf(kind), way = ways(kind, how);
    var colour = (how && how.colour) || it.colour || (parts ? parts[0] : "");
    var css = "thing" + (how && how.plain ? " plain" : "") + (colour ? " c-" + colour : "");
    function px(v) { return x + s * way[0](v); }
    function py(v) { return y + s * way[1](v); }
    // A round part: a circle, or an oval when it reaches further one way than the other.
    function round(name, cx, cy, across, up, fill) {
      var rx = s * across * way[0].by, ry = s * up * way[1].by;
      var at = ' class="' + name + '"' + (fill ? ' fill="' + fill + '"' : "") + ' cx="' + r(px(cx)) + '" cy="' + r(py(cy)) + '" ';
      return rx === ry ? "<circle" + at + 'r="' + r(rx) + '"/>' : "<ellipse" + at + 'rx="' + r(rx) + '" ry="' + r(ry) + '"/>';
    }
    var pic = custom && custom.image ? (how && how.colour && parts ? "" :
      how && how.plain ? (custom.outline || (parts ? "" : custom.image)) : custom.image) : "";
    if (pic) {
      var left = px(-10.5), top = py(-10.5), right = px(10.5), bottom = py(10.5);
      var stretched = !!(how && ((how.tall && how.tall !== 1) || (how.long && how.long !== 1)));
      d.room(px(-11), py(-11)).room(px(11), py(11));
      return d.parts.push('<g class="' + css + '"><image class="stamp" href="' + pic + '" x="' + r(left) + '" y="' + r(top) +
        '" width="' + r(right - left) + '" height="' + r(bottom - top) +
        '" preserveAspectRatio="' + (stretched ? "none" : "xMidYMid meet") + '"/></g>');
    }
    if (parts) {
      d.room(px(-11), py(-11)).room(px(11), py(11));
      return d.parts.push('<g class="' + css + '">' + parts.slice(1).map(function (p) {
        var cls = typeof p[0] === "string" ? p[0] : p[0].cls;
        var hex = typeof p[0] === "string" ? "" : p[0].hex;
        if (typeof p[1] === "string") { return '<path class="' + cls + '"' + (hex ? ' fill="' + hex + '"' : "") + ' d="' + pathAt(p[1], px, py) + '"/>'; }
        return round(cls, p[1], p[2], p[3], p.length === 4 ? p[3] : p[4], hex);
      }).join("") + "</g>");
    }
    if (kind === "square") { return d.rect(css, px(-8), py(-8), px(8) - px(-8), py(8) - py(-8), 2); }
    if (kind === "rectangle") { return d.rect(css, px(-11), py(-7), px(11) - px(-11), py(7) - py(-7), 2); }
    if (has(CORNERS, kind)) { return d.shape(css, CORNERS[kind].map(function (c) { return [px(c[0]), py(c[1])]; })); }
    var flat = kind === "oval" || kind === "heart" ? FLAT[kind] : FLAT.circle;
    d.room(px(-flat[0]), py(-flat[1])).room(px(flat[0]), py(flat[1]));
    d.parts.push(kind === "heart" ? '<path class="' + css + '" d="' + pathAt(HEART, px, py) + '"/>' : round(css, 0, 0, flat[0], flat[1]));
  }

  // Objects to count: {objects: 7, as, row, scatter, crossed}, or a list of groups. One group is drawn in rows of ten
  // (or of row); several groups one under the other, lined up, so equal groups make an array. scatter spreads them
  // about instead, all groups mixed together, in the same places every time. crossed crosses out the last ones drawn.
  // mark and any: the child marks some of them, as on things to pick from, and the key marks the ones the answer names.
  function objects(figure, rich, say) {
    var groups = [].concat(figure.objects), kinds = [].concat(figure.as || "circle"), d = new Drawing(), places = [], i;
    // The biggest thing in the picture sets how far apart they all stand, so big ones never touch.
    var most = Math.max.apply(null, kinds.map(function (kind) { return named(kind).scale; })), pitch = 26 * most;
    groups.forEach(function (count, g) {
      for (i = 0; i < count; i++) {
        places.push(groups.length > 1 ? [i * pitch, g * pitch, g] : [i % (figure.row || 10) * pitch, Math.floor(i / (figure.row || 10)) * pitch, g]);
      }
    });
    if (figure.scatter) {
      // More squares than objects, picked in an order that is mixed up but never changes, each object a little
      // off the middle of its square: far enough apart never to touch, and not in rows.
      var total = places.length, cols = Math.ceil(Math.sqrt(total * 2.2)), rows = Math.ceil(total * 1.6 / cols), cells = [], square = 36 * most;
      var seed = total * 7919 + groups.length * 104729;
      var next = function () { seed = seed * 48271 % 2147483647; return seed / 2147483647; };
      for (i = 0; i < cols * rows; i++) { cells.push([i % cols, Math.floor(i / cols)]); }
      for (i = cells.length - 1; i > 0; i--) {
        var j = Math.floor(next() * (i + 1)), kept = cells[i];
        cells[i] = cells[j]; cells[j] = kept;
      }
      places.forEach(function (place, n) {
        place[0] = cells[n][0] * square + (next() - 0.5) * 13 * most;
        place[1] = cells[n][1] * square + (next() - 0.5) * 13 * most;
      });
    }
    var marks = figure.mark === undefined ? null : marking(figure, say && say.answer, places.length);
    places.forEach(function (place, n) {
      thing(d, kinds[Math.min(place[2], kinds.length - 1)], place[0], place[1], 0, marks && marks.how(n));
    });
    places.slice(places.length - (figure.crossed || 0)).forEach(function (place) {
      d.cross(place[0], place[1], 11 * named(kinds[Math.min(place[2], kinds.length - 1)]).scale);
    });
    places.forEach(function (place, n) {
      var reach = 11 * named(kinds[Math.min(place[2], kinds.length - 1)]).scale + 2.5;
      if (marks) { markAt(d, marks.of(n), place[0], place[1], reach, reach, 3); }
    });
    return d.done("objects", groups.join(", ") + (figure.crossed ? " − " + figure.crossed : ""));
  }

  // A ten frame: {ten_frame: 7, frames, crossed}. Two rows of five squares, filled along the top row first. More than
  // ten runs on into a second frame. [8, 5] is 8 counters and 5 more of a second colour. 0 leaves the frame empty.
  function tenFrame(figure) {
    var groups = [].concat(figure.ten_frame), total = sum(groups), frames = Math.max(figure.frames || 1, Math.ceil(total / 10));
    var d = new Drawing(), square = 30, step = 5 * square + 22, f, i;
    for (f = 0; f < frames; f++) {
      for (i = 0; i < 10; i++) { d.rect("cell", f * step + i % 5 * square, Math.floor(i / 5) * square, square, square); }
      d.rect("frame", f * step, 0, 5 * square, 2 * square);
    }
    for (i = 0; i < total; i++) {
      var x = Math.floor(i / 10) * step + i % 5 * square + square / 2, y = Math.floor(i % 10 / 5) * square + square / 2;
      d.circle("counter" + (i >= groups[0] ? " second" : ""), x, y, 10.5);
      if (i >= total - (figure.crossed || 0)) { d.cross(x, y, 11.5); }
    }
    return d.done("ten_frame", groups.join(" + "));
  }

  // Base-ten blocks: {blocks: 134}, or [hundreds, tens, ones] to draw exactly those. A flat of a hundred squares, a
  // rod of ten and a one, each ten times the last: flats four to a row, rods ten to a row, ones in columns of five.
  function blocks(figure) {
    var n = figure.blocks, counts = Array.isArray(n) ? n : [Math.floor(n / 100), Math.floor(n / 10) % 10, n % 10];
    var d = new Drawing(), u = 8, x = 0, i, k;
    // The lines between the squares of a block that is `across` squares by `up`.
    function squares(left, top, across, up) {
      for (k = 1; k < across; k++) { d.line("unit", left + k * u, top, left + k * u, top + up * u); }
      for (k = 1; k < up; k++) { d.line("unit", left, top + k * u, left + across * u, top + k * u); }
    }
    for (i = 0; i < counts[0]; i++) {
      var fx = i % 4 * (10 * u + 8), fy = Math.floor(i / 4) * (10 * u + 8);
      d.rect("block flat", fx, fy, 10 * u, 10 * u);
      squares(fx, fy, 10, 10);
    }
    if (counts[0]) { x = Math.min(counts[0], 4) * (10 * u + 8) + 6; }
    for (i = 0; i < counts[1]; i++) {
      var rx = x + i % 10 * (u + 6), ry = Math.floor(i / 10) * (10 * u + 8);
      d.rect("block rod", rx, ry, u, 10 * u);
      squares(rx, ry, 1, 10);
    }
    if (counts[1]) { x += Math.min(counts[1], 10) * (u + 6) + 8; }
    for (i = 0; i < counts[2]; i++) { d.rect("block one", x + Math.floor(i / 5) * (u + 6), i % 5 * (u + 6), u, u); }
    return d.done("blocks", counts.map(function (count, place) { return count ? count + " × " + [100, 10, 1][place] : ""; }).filter(Boolean).join(", "));
  }

  // A number bond: {bond: [whole, part, part]}, or three parts. The whole on top, joined to each part below it.
  // "?" marks the number asked for, and "" leaves a circle empty to fill in.
  function bond(figure, rich, say) {
    var labels = figure.bond.map(say), parts = labels.length - 1, d = new Drawing(say.marked), radius = 22;
    var spread = parts === 2 ? 46 : 60, places = [[0, 0]];
    for (var i = 0; i < parts; i++) { places.push([(i - (parts - 1) / 2) * spread * (parts === 2 ? 2 : 1), 80]); }
    places.slice(1).forEach(function (place) { d.line("link", 0, 0, place[0], place[1]); });
    places.forEach(function (place, n) {
      d.circle("bond", place[0], place[1], radius);
      if (labels[n] !== "") { d.text(labels[n], place[0], place[1]); }
    });
    function shown(text) { return text === "" ? "_" : text; }
    return d.done("bond", shown(labels[0]) + " = " + labels.slice(1).map(shown).join(" + "));
  }

  // Tally marks from (x, y) down: four upright and the fifth across them, a gap after each five.
  function tallyMarks(d, count, x, y) {
    for (var i = 0; i < count; i++) {
      var left = x + Math.floor(i / 5) * 44, k = i % 5;
      if (k < 4) { d.line("tally", left + k * 8, y, left + k * 8, y + 22); }
      else { d.line("tally", left - 5, y + 18, left + 29, y + 4); }
    }
  }
  function tallyWide(count) { return count ? Math.floor((count - 1) / 5) * 44 + ((count - 1) % 5 === 4 ? 29 : (count - 1) % 5 * 8) : 0; }

  // A chart of named rows, as tally marks and a pictograph both are: a title over it if it has one, a name at the left
  // of each row, and to its right whatever cell draws from (x, y), the left end and the middle of the row.
  function chart(d, rows, say, title, room, cell) {
    var names = rows.map(function (row) { return say(row[0]); }), high = 36;
    var first = Math.max.apply(null, [56].concat(names.map(function (name) { return wideOf(name) + 24; }))), wide = first + room + 28;
    d.rect("chart", 0, 0, wide, rows.length * high);
    if (say(title)) { d.text(say(title), wide / 2, -16); }
    d.line("rule", first, 0, first, rows.length * high);
    rows.forEach(function (row, n) {
      if (n) { d.line("rule", 0, n * high, wide, n * high); }
      if (names[n] !== "") { d.text(names[n], first / 2, n * high + high / 2); }
      cell(row[1], first + 14, n * high + high / 2);
    });
    return (say(title) ? say(title) + ": " : "") + rows.map(function (row, n) { return (names[n] ? names[n] + " " : "") + row[1]; }).join(", ");
  }

  // Tally marks: {tally: 7}, or a chart {tally: [[name, count], ...], title}. A count of 0 leaves its row to fill in.
  function tally(figure, rich, say) {
    var d = new Drawing(say.marked);
    if (!Array.isArray(figure.tally)) {
      tallyMarks(d, figure.tally, 0, 0);
      return d.done("tally", String(figure.tally));
    }
    var most = Math.max.apply(null, figure.tally.map(function (row) { return tallyWide(row[1]); }));
    return d.done("tally", chart(d, figure.tally, say, figure.title, Math.max(100, most), function (count, x, y) { tallyMarks(d, count, x, y - 11); }));
  }

  // A pictograph: {pictograph: [[name, number], ...], each, as, title}. A row of pictures beside each name, one for
  // every `each` of its number (1 when left out), and under the chart a key that says what one picture stands for.
  function pictograph(figure, rich, say) {
    var d = new Drawing(say.marked), each = figure.each || 1, kind = figure.as || "circle", rows = figure.pictograph;
    var most = Math.max.apply(null, rows.map(function (row) { return row[1] / each; }));
    var label = chart(d, rows, say, figure.title, Math.max(100, most * 26 - 8), function (number, x, y) {
      for (var i = 0; i < number / each; i++) { thing(d, kind, x + 11 + i * 26, y, 1); }
    });
    var under = rows.length * 36 + 20;
    thing(d, kind, 12, under, 1);
    d.text("= " + each, 26 + wideOf("= " + each) / 2, under);
    return d.done("pictograph", label);
  }

  // A clock: {clock: "3:30"}. Twelve numbers, a mark for every minute, a short hand for the hour, which moves on as
  // the minutes pass, and a long hand for the minutes. "" draws the face with no hands, for the student to draw them.
  function clock(figure) {
    var d = new Drawing(), face = 62, time = /^(\d+):(\d\d)$/.exec(figure.clock), i;
    function hand(css, turn, reach) { d.line(css, 0, 0, reach * Math.sin(turn), -reach * Math.cos(turn)); }
    d.circle("face", 0, 0, face);
    for (i = 0; i < 60; i++) {
      var turn = i * Math.PI / 30, from = face - (i % 5 ? 4 : 8);
      d.line(i % 5 ? "tick" : "tick major", from * Math.sin(turn), -from * Math.cos(turn), face * Math.sin(turn), -face * Math.cos(turn));
    }
    for (i = 1; i <= 12; i++) { d.small(String(i), 44 * Math.sin(i * Math.PI / 6), -44 * Math.cos(i * Math.PI / 6)); }
    if (time) {
      hand("hand hour", (Number(time[1]) % 12 + Number(time[2]) / 60) * Math.PI / 6, 23);
      hand("hand minute", Number(time[2]) * Math.PI / 30, 35);
    }
    d.circle("pin", 0, 0, 3);
    return d.done("clock", time ? figure.clock : "--:--");
  }

  // Money: {money: ["quarter", "dime", 5, 1]}. A name is a coin and a number is a bill of that many dollars. A coin is
  // a disc in proportion to the real one, with its value on it: [cents, millimetres across]. A bill is not to that scale.
  var COINS = { penny: [1, 19.05], nickel: [5, 21.21], dime: [10, 17.91], quarter: [25, 24.26] };
  function money(figure) {
    var d = new Drawing(), x = 0, y = 0, labels = [];
    figure.money.forEach(function (item) {
      var coin = COINS[item], wide = coin ? coin[1] * 1.8 : 92, label = coin ? coin[0] + "¢" : "$" + item;
      if (x && x + wide > 440) { x = 0; y += 54; }
      if (coin) {
        d.circle("coin" + (item === "penny" ? " copper" : ""), x + wide / 2, y, wide / 2);
        d.small(label, x + wide / 2, y);
      } else {
        d.rect("bill", x, y - 20, wide, 40, 3);
        d.rect("bill-edge", x + 5, y - 15, wide - 10, 30, 2);
        d.text(label, x + wide / 2, y);
      }
      labels.push(label);
      x += wide + 8;
    });
    return d.done("money", labels.join(", "));
  }

  // A ruler: {ruler: 6, unit, marks, measure}. Numbered from 0 to its length, with its 0 in from the end, as on a real
  // one. marks cuts each unit into halves, quarters, eighths or tenths. measure lays up to two things along its top
  // edge, each [from, to]. It is a picture and not life-size: an inch on it is not an inch on the paper.
  function ruler(figure, rich, say) {
    var length = figure.ruler, cuts = figure.marks ? Number(figure.marks.split("/")[1]) : 1, long = Math.min(460, length * 44);
    var d = new Drawing(say.marked), unit = say(figure.unit), i;
    var bars = !figure.measure ? [] : Array.isArray(figure.measure[0]) ? figure.measure : [figure.measure];
    function X(value) { return number(value) / length * long; }
    bars.forEach(function (bar, n) { d.rect("measure", X(bar[0]), -17 - n * 19, X(bar[1]) - X(bar[0]), 14); });
    d.rect("ruler", -16, 0, long + 32, unit ? 50 : 36, 3);
    for (i = 0; i <= length * cuts; i++) {
      var x = i / (length * cuts) * long, whole = i % cuts === 0;
      d.line(whole ? "tick major" : "tick", x, 0, x, whole ? 13 : i * 2 % cuts === 0 ? 9 : i * 4 % cuts === 0 ? 6.5 : 4.5);
    }
    for (i = 0; i <= length; i++) { d.small(String(i), i / length * long, 23); }
    if (unit) { d.small(unit, -8 + plainWide(unit) * 6 / 14, 39); }
    return d.done("ruler", ["0 – " + length + (unit ? " " + unit : "")].concat(bars.map(function (bar) { return bar[0] + " – " + bar[1]; })).join("; "));
  }

  /* ---------- pictures a child answers on, before they can read ---------- */

  // Squares in rows of five with a counter in the first `filled` of them, its corner at (x, y).
  function frame(d, x, y, cells, filled, square) {
    var i;
    for (i = 0; i < cells; i++) { d.rect("cell", x + i % 5 * square, y + Math.floor(i / 5) * square, square, square); }
    d.rect("frame", x, y, 5 * square, cells / 5 * square);
    for (i = 0; i < filled; i++) {
      d.circle("counter", x + (i % 5 + 0.5) * square, y + (Math.floor(i / 5) + 0.5) * square, square * 0.35);
    }
  }
  // A five frame: {five_frame: 3}. One row of five squares, filled from the left. 0 leaves it empty.
  function fiveFrame(figure) {
    var d = new Drawing();
    frame(d, 0, 0, 5, figure.five_frame, 30);
    return d.done("five_frame", String(figure.five_frame));
  }
  // A number card: {card: 3}. The numeral, and under it that many dots in a five frame, or in a ten frame past 5.
  function card(figure) {
    var d = new Drawing(), count = figure.card, cells = count > 5 ? 10 : 5, square = 18;
    d.rect("card", 0, 0, 110, 70 + cells / 5 * square, 9);
    d.numeral(count, 55, 30);
    frame(d, 10, 58, cells, count, square);
    return d.done("card", String(count));
  }
  // A number path: {path: 5, missing}. A row of boxes numbered from 1, ten to a row. A missing number leaves its
  // box empty, for the child to write it.
  function path(figure) {
    var d = new Drawing(), missing = figure.missing || [], square = 34;
    for (var n = 1; n <= figure.path; n++) {
      var x = (n - 1) % 10 * square, y = Math.floor((n - 1) / 10) * (square + 10);
      d.rect("step", x, y, square, square);
      if (missing.indexOf(n) < 0) { d.text(String(n), x + square / 2, y + square / 2); }
    }
    return d.done("path", "1 – " + figure.path);
  }

  // One thing to pick or to match: a thing by name, drawn large; a numeral; or a small picture of its own, such as
  // a group to count. It comes back as its size, and how to draw it with its middle on (x, y). how: for a thing by
  // name, how many times as tall or as long to draw it, and whether with no colour.
  var LARGE = 3.4, HIGHEST = 150;
  function itemOf(what, rich, say, fit, how) {
    if (typeof what === "number") {
      return { wide: String(what).length * 25, tall: 38, draw: function (d, x, y) { d.numeral(what, x, y); } };
    }
    if (typeof what === "string") {
      var s = LARGE * named(what).scale * fit, way = ways(named(what).kind, how), reach = reachFor(named(what).kind)[1];
      // high and middle: how high the thing itself is, and where its middle lies, for laying things close.
      return { wide: (22 + way[0].more) * s, tall: (22 + way[1].more) * s, high: (reach[1] - reach[0] + way[1].more) * s,
        middle: (reach[0] + reach[1]) / 2 * s, draw: function (d, x, y) { thing(d, what, x, y, s, how); } };
    }
    var inner = DRAW[kindOf(what)](what, rich, say);
    return { wide: inner.box[2], tall: inner.box[3], draw: function (d, x, y) { d.inset(inner, x, y); } };
  }
  // How wide a place each of these things needs, so that all the places can be one size.
  function placeFor(items) { return Math.max(90, Math.max.apply(null, items.map(function (item) { return item.wide; })) + 26); }
  // The things of one row, or of two rows to match, measured. Things by name are drawn a little smaller when that
  // is what keeps the longest row on the sheet in one line, or the tallest of them on the page. A row that holds a
  // picture of its own runs on instead. hows: how to draw each thing of the first row. stacked: they go one under
  // another, so the row's length does not matter.
  function itemsOf(rows, rich, say, hows, stacked) {
    function measured(fit) {
      return rows.map(function (row, n) { return row.map(function (what, i) { return itemOf(what, rich, say, fit, n === 0 && hows ? hows[i] : null); }); });
    }
    function all(items) { return [].concat.apply([], items); }
    var listed = all(rows), items = measured(1), wide = placeFor(all(items)), fit = 1;
    var longest = Math.max.apply(null, rows.map(function (row) { return row.length; }));
    if (!stacked && longest * wide > 560 && !listed.some(function (what) { return typeof what === "object"; })) {
      fit = (560 / longest - 26) / (wide - 26);
    }
    var highest = Math.max.apply(null, all(items).map(function (item) { return item.tall; })) * fit;
    if (hows && highest > HIGHEST) { fit *= HIGHEST / highest; }
    return fit === 1 ? items : measured(fit);
  }
  // Things set out in a row, each in a place of its own, wide across, the row centred on x = 0. Returns each
  // place's middle. A row too long for the sheet is shared out evenly over as many rows as it needs. stand: things
  // of different heights stand on one line, so that they can be compared. room: how much to leave under each row,
  // for a box to write in. foot is where a thing's place ends and that room begins.
  function setOut(d, items, top, wide, stand, room) {
    var highest = Math.max.apply(null, items.map(function (item) { return item.tall; })), tall = highest + 22, pitch = tall + (room || 0);
    var rows = Math.ceil(items.length / Math.max(1, Math.floor(560 / wide + 1e-6))), row = Math.ceil(items.length / rows);
    return items.map(function (item, i) {
      var x = (i % row + 0.5 - row / 2) * wide, from = top + Math.floor(i / row) * pitch, y = from + tall / 2;
      d.rect("place", x - wide / 2, from, wide, tall);
      if (stand) { y += (highest - item.tall) / 2; }
      item.draw(d, x, y);
      return { x: x, y: y, wide: item.wide, tall: item.tall, under: top + rows * pitch, foot: from + tall };
    });
  }
  // Things of different lengths, one under another with their left ends in line and no more room between them
  // than a circle round one needs, so that they can be compared.
  function stack(d, items) {
    var longest = Math.max.apply(null, items.map(function (item) { return item.wide; })), top = 0;
    return items.map(function (item) {
      var at = { x: (item.wide - longest) / 2, y: top + 13 + item.high / 2, wide: item.wide, tall: item.high, start: -longest / 2 - 13 };
      d.rect("place", -longest / 2 - 13, top, longest + 26, item.high + 26);
      item.draw(d, at.x, at.y - item.middle);
      top += item.high + 26;
      return at;
    });
  }
  // The numbers in a checked answer such as "1, 3": which ones to circle, or which partner each thing is joined to.
  function numbersIn(answer) {
    return answer === undefined ? [] : String(answer).split(",").map(function (n) { return Number(n.trim()); });
  }

  // How a child marks the things that fit on a picture: a circle, a cross or a box round each; "color", which draws
  // every thing with no colour, to be coloured in; a colour by name, to colour them that colour; or "number", a box
  // by each thing to write a number in. A picture can ask for more than one at once, as a list.
  var WAYS = ["circle", "cross", "box", "color", "number"];
  function colours(way) { return way === "color" || has(COLOURS, String(way)); }
  // What a picture's marks come to, for its count of things. On a worksheet nothing is marked. On a key the checked
  // answer says what is: the places of the things for each way in turn, "1, 3; 2"; with any, how many for each way,
  // "3; 2", marked from the first thing on; and for numbers, the number by each thing, "2, 3, 1".
  function marking(figure, answer, count) {
    var asked = [].concat(figure.mark === undefined ? "circle" : figure.mark).map(String), numbered = asked[0] === "number";
    var groups = answer === undefined ? [] : String(answer).split(";").map(numbersIn), of = [], next = 0;
    groups.forEach(function (group, g) {
      var way = WAYS.indexOf(asked[g]) >= 0 || has(COLOURS, String(asked[g])) ? asked[g] : null;
      if (numbered || !way) { return; }
      if (!figure.any) { return group.forEach(function (n) { if (n >= 1 && n <= count) { of[n - 1] = way; } }); }
      for (var i = 0; i < group[0] && next < count; i++) { of[next++] = way; }
    });
    var paints = asked.some(colours);
    return { numbered: numbered, numbers: numbered && groups[0] || [],
      of: function (i) { return of[i] || null; },
      // How to draw thing i: with no colour when the picture is one to colour in, unless the answer colours it.
      how: function (i, how) {
        how = how || {};
        how.plain = paints && !colours(of[i]);
        how.colour = has(COLOURS, String(of[i])) ? of[i] : "";
        return how;
      } };
  }
  // One mark on a key, round a thing whose middle is (x, y) and which reaches across and up from there. A thing
  // to colour is drawn coloured instead, so it gets none.
  function markAt(d, way, x, y, across, up, inset) {
    inset = inset === undefined ? 6 : inset;
    if (way === "cross") {
      d.line("strike", x - across + inset, y - up + inset, x + across - inset, y + up - inset);
      d.line("strike", x - across + inset, y + up - inset, x + across - inset, y - up + inset);
    }
    if (way === "box") { d.rect("ring", x - across, y - up, 2 * across, 2 * up, 4); }
    if (way === "circle") {
      d.room(x - across, y - up).room(x + across, y + up);
      d.parts.push('<ellipse class="ring" cx="' + r(x) + '" cy="' + r(y) + '" rx="' + r(across) + '" ry="' + r(up) + '"/>');
    }
  }
  // A box to write a number in, its middle on (x, y). On a key the number is in it.
  var WRITE = 38;
  function writeIn(d, x, y, number) {
    d.rect("write", x - WRITE / 2, y - WRITE / 2, WRITE, WRITE, 4);
    if (number !== undefined && !isNaN(number)) {
      d.marked[String(number)] = true;
      d.text(String(number), x, y);
    }
  }

  // Things to pick from: {pick: ["blue fish", "red apple", {objects: 3}, 4], mark, any, tall, long}. The child marks
  // the ones that fit. tall or long gives each thing a height or a length to compare, as so many times its own.
  // mark is how the child marks them (see WAYS), a circle round each when left out. On the key the ones the checked
  // answer names are marked that way: "1, 3" is the first and the third.
  function pick(figure, rich, say) {
    var d = new Drawing(), marks = marking(figure, say.answer, figure.pick.length);
    var hows = figure.pick.map(function (what, i) { return marks.how(i, { tall: figure.tall && figure.tall[i], long: figure.long && figure.long[i] }); });
    var items = itemsOf([figure.pick], rich, say, hows, !!figure.long)[0];
    var places = figure.long ? stack(d, items) : setOut(d, items, 0, placeFor(items), !!figure.tall, marks.numbered ? WRITE + 10 : 0);
    places.forEach(function (at, i) {
      markAt(d, marks.of(i), at.x, at.y, at.wide / 2 + 10, at.tall / 2 + 10);
      if (!marks.numbered) { return; }
      // Under a thing in a row; at the start of its row when the things lie one under another.
      if (figure.long) { return writeIn(d, at.start - 8 - WRITE / 2, at.y, marks.numbers[i]); }
      writeIn(d, at.x, at.foot + 4 + WRITE / 2, marks.numbers[i]);
    });
    return d.done("pick", String(figure.pick.length));
  }

  // Two rows to match: {match: [[above...], [below...]]}. A dot under each thing above and over each thing below,
  // and room between for the child to draw a line from one to its partner. On the key the lines are drawn: the
  // checked answer "2, 3, 1" joins the first thing above to the second below, and so on.
  function match(figure, rich, say) {
    var d = new Drawing(), rows = itemsOf(figure.match, rich, say);
    // One size of place for both rows, so that a thing above stands over a thing below.
    var wide = placeFor(rows[0].concat(rows[1]));
    var above = setOut(d, rows[0], 0, wide), from = above[0].under + 8, to = from + 96;
    var below = setOut(d, rows[1], to + 8, wide);
    above.forEach(function (at) { d.circle("dot", at.x, from, 3.4); });
    below.forEach(function (at) { d.circle("dot", at.x, to, 3.4); });
    numbersIn(say.answer).forEach(function (n, i) {
      if (above[i] && below[n - 1]) { d.line("join", above[i].x, from, below[n - 1].x, to); }
    });
    return d.done("match", rows[0].length + ", " + rows[1].length);
  }

  // A pattern: {pattern: ["red circle", "blue square", "red circle", "?"]}. A row of things, and an empty box at each
  // "?" for the child to draw what goes there. On the key the checked answer is drawn in the box: "red circle", or
  // "heart, star" for two boxes.
  function pattern(figure, rich, say) {
    var d = new Drawing(), names = figure.pattern, filled = say.answer === undefined ? [] : String(say.answer).split(",");
    var most = Math.max.apply(null, names.concat(filled).map(function (name) { return name === "?" ? 1 : named(name.trim()).scale; }));
    var pitch = 58 * most, size = 48 * most, blanks = 0;
    names.forEach(function (name, i) {
      var x = i * pitch, given = name === "?" ? (filled[blanks++] || "").trim() : name;
      if (name === "?") { d.rect("blank" + (given ? " checked" : ""), x - size / 2, -size / 2, size, size, 7); }
      if (given) { thing(d, given, x, 0, 2.2 * named(given).scale * (name === "?" ? 0.84 : 1)); }
    });
    return d.done("pattern", String(names.length));
  }

  // A scene: {scene: [...], room, grid, mark}. Things set down where the pack says, on a plain 40 to the unit,
  // across and then up from its bottom left. Each is one of:
  //   {thing: "red ball", at: [x, y], size, turn, tall, long}   size: how many units across its square is (1 when
  //                                                             left out); turn: so many degrees clockwise
  //   {label: "A", at: [x, y]}
  //   {line: [x1, y1, x2, y2], as}                              as: "dashed" or "arrow"
  //   {ten_frame: 7, at: [x, y]}                                a small picture of its own, its middle there
  // room keeps a space [wide, high] whatever is in it, and grid rules that space in squares. mark: the child marks
  // some of the things, and the key marks the ones the answer names by their place in the list.
  var UNIT = 40;
  // The box round some points: [left, top, right, bottom].
  function boxOf(corners) {
    var xs = corners.map(function (c) { return c[0]; }), ys = corners.map(function (c) { return c[1]; });
    return [Math.min.apply(null, xs), Math.min.apply(null, ys), Math.max.apply(null, xs), Math.max.apply(null, ys)];
  }
  function scene(figure, rich, say) {
    var d = new Drawing(say.marked), items = [].concat(figure.scene), room = figure.room, bounds = [], i;
    var marks = figure.mark === undefined ? null : marking(figure, say.answer, items.length);
    function X(x) { return (Number(x) || 0) * UNIT; }
    function Y(y) { return -(Number(y) || 0) * UNIT; }
    if (room) {
      d.room(0, 0).room(X(room[0]), Y(room[1]));
      for (i = 0; figure.grid && i <= room[0]; i++) { d.line("grid", X(i), 0, X(i), Y(room[1])); }
      for (i = 0; figure.grid && i <= room[1]; i++) { d.line("grid", 0, Y(i), X(room[0]), Y(i)); }
    }
    items.forEach(function (item, n) {
      item = item || {};
      var at = [].concat(item.at || [0, 0]), x = X(at[0]), y = Y(at[1]), kind = kindOf(item);
      if (Array.isArray(item.line)) {
        var a = [X(item.line[0]), Y(item.line[1])], b = [X(item.line[2]), Y(item.line[3])];
        d.line("stroke" + (item.as === "dashed" ? " dashed" : ""), a[0], a[1], b[0], b[1]);
        var far = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / far, uy = (b[1] - a[1]) / far;
        if (item.as === "arrow") {
          d.shape("arrow", [b, [b[0] - 10 * ux - 4.5 * uy, b[1] - 10 * uy + 4.5 * ux], [b[0] - 10 * ux + 4.5 * uy, b[1] - 10 * uy - 4.5 * ux]]);
        }
        return;
      }
      if (item.label !== undefined) { return d.text(say(item.label), x, y); }
      // Geometry, in the scene's own units: a shape through its corners, a circle by its radius, an arc between two
      // directions and a dot with its name. All but the dot can be marked, like a thing.
      var paint = "stroke" + (item.fill ? " filled c-" + item.fill : "") + (item.as === "dashed" ? " dashed" : "");
      if (Array.isArray(item.polygon)) {
        var corners = item.polygon.map(function (c) { return [X(c[0]), Y(c[1])]; });
        d.shape(paint, corners);
        bounds[n] = boxOf(corners);
        return;
      }
      if (item.circle !== undefined) {
        var radius = (Number(item.circle) || 0) * UNIT;
        d.circle(paint, x, y, radius);
        bounds[n] = [x - radius, y - radius, x + radius, y + radius];
        return;
      }
      if (Array.isArray(item.arc)) {
        var from = Number(item.arc[0]) || 0, to = Number(item.arc[1]) || 0, reach = (Number(item.size) || 0.6) * UNIT, far = (Number(item.rays) || 0) * UNIT;
        var toward = function (degrees, length) { return [x + length * Math.cos(degrees * Math.PI / 180), y - length * Math.sin(degrees * Math.PI / 180)]; };
        var a = toward(from, reach), b = toward(to, reach), reached = [[x, y], a, b];
        if (far) {
          [from, to].forEach(function (degrees) { var end = toward(degrees, far); reached.push(end); d.line("stroke", x, y, end[0], end[1]); });
        }
        for (var degrees = from; degrees < to; degrees += 15) { reached.push(toward(degrees, reach)); }
        bounds[n] = boxOf(reached);
        d.room(bounds[n][0], bounds[n][1]).room(bounds[n][2], bounds[n][3]);
        if (item.as === "square") {
          // The mark of a right angle: the two other sides of a small square in its corner.
          return d.parts.push('<path class="corner" d="M ' + r(a[0]) + " " + r(a[1]) + " L " + r(a[0] + b[0] - x) + " " + r(a[1] + b[1] - y) + " L " + r(b[0]) + " " + r(b[1]) + '"/>');
        }
        if (to - from >= 360) { return d.circle("arc", x, y, reach); }
        // Anticlockwise on the page, the way an angle is measured; the long way round when it is more than half a turn.
        return d.parts.push('<path class="arc" d="M ' + r(a[0]) + " " + r(a[1]) + " A " + r(reach) + " " + r(reach) + " 0 " + (to - from > 180 ? 1 : 0) + " 0 " + r(b[0]) + " " + r(b[1]) + '"/>');
      }
      if (item.dot !== undefined) {
        d.circle("dot", x, y, 3);
        var called = say(item.dot);
        if (called !== "") { d.text(called, x + 7 + wideOf(called) / 2, y - 12); }
        return;
      }
      if (typeof item.thing === "string") {
        // Drawn on its own first, to learn how far it reaches, then set down turned.
        var one = new Drawing(), turn = (Number(item.turn) || 0) * Math.PI / 180, how = { tall: Number(item.tall) || 0, long: Number(item.long) || 0 };
        thing(one, item.thing, x, y, UNIT / 22 * (Number(item.size) || 1) * named(item.thing).scale, marks ? marks.how(n, how) : how);
        var corners = [[one.left, one.top], [one.right, one.top], [one.right, one.bottom], [one.left, one.bottom]].map(function (c) {
          var dx = c[0] - x, dy = c[1] - y;
          return [x + dx * Math.cos(turn) - dy * Math.sin(turn), y + dx * Math.sin(turn) + dy * Math.cos(turn)];
        });
        var xs = corners.map(function (c) { return c[0]; }), ys = corners.map(function (c) { return c[1]; });
        bounds[n] = [Math.min.apply(null, xs), Math.min.apply(null, ys), Math.max.apply(null, xs), Math.max.apply(null, ys)];
        d.room(bounds[n][0], bounds[n][1]).room(bounds[n][2], bounds[n][3]);
        return d.parts.push(turn ? '<g transform="rotate(' + r(Number(item.turn)) + " " + r(x) + " " + r(y) + ')">' + one.parts.join("") + "</g>" : one.parts.join(""));
      }
      if (kind && kind !== "scene" && kind !== "pick" && kind !== "match" && kind !== "pattern") {
        var inner = DRAW[kind](item, rich, say);
        d.inset(inner, x, y);
        bounds[n] = [x - inner.box[2] / 2, y - inner.box[3] / 2, x + inner.box[2] / 2, y + inner.box[3] / 2];
      }
    });
    bounds.forEach(function (b, n) {
      if (marks && b) { markAt(d, marks.of(n), (b[0] + b[2]) / 2, (b[1] + b[3]) / 2, (b[2] - b[0]) / 2 + 6, (b[3] - b[1]) / 2 + 6); }
    });
    return d.done("scene", String(items.length));
  }

  // A spinner: {spinner: [1, 2, 3]}. A circle in equal parts, the first starting at the top and the rest following
  // clockwise. A part holds a number or a thing by name, or is a colour. Nothing points: a child spins a paper clip
  // round a pencil point held on the middle.
  function spinner(figure) {
    var d = new Drawing(), parts = figure.spinner, R = 80, turn = 2 * Math.PI / parts.length;
    function at(angle, reach) { return [reach * Math.sin(angle), -reach * Math.cos(angle)]; }
    d.room(-R, -R).room(R, R);
    parts.forEach(function (what, i) {
      var from = at(i * turn, R), to = at((i + 1) * turn, R), colour = typeof what === "string" && has(COLOURS, what);
      d.parts.push('<path class="sector' + (colour ? " c-" + what : "") + '" d="M0 0 L' + r(from[0]) + " " + r(from[1]) +
        " A" + R + " " + R + " 0 0 1 " + r(to[0]) + " " + r(to[1]) + ' Z"/>');
    });
    parts.forEach(function (what, i) {
      var middle = at((i + 0.5) * turn, R * 0.58);
      if (typeof what === "number") { return d.numeral(what, middle[0], middle[1]); }
      if (!has(COLOURS, what)) { thing(d, what, middle[0], middle[1], Math.min(2.2, 1.1 + 2.2 / parts.length) * named(what).scale); }
    });
    d.circle("pin", 0, 0, 3.5);
    return d.done("spinner", String(parts.length));
  }

  // A bar graph: {bar_graph: [[name, number], ...], step, top, title, axes, joined, flat, legend}. The scale counts in
  // steps from 0 to top. A name with two or three numbers stands that many bars side by side, each in its own tone,
  // and legend says which is which. flat lays the bars on their side, from one line at the left, with the scale
  // along the bottom. A bar of 0 is not drawn: it is for the student. axes names what the bars are, then what the
  // scale counts.
  var SERIES = ["", " second", " third"];
  function barGraph(figure, rich, say) {
    var d = new Drawing(say.marked), rows = figure.bar_graph, step = figure.step || 1, flat = figure.flat === true, many = rows[0].length - 1;
    var tallest = Math.max.apply(null, rows.map(function (row) { return Math.max.apply(null, row.slice(1)); }));
    var top = figure.top || Math.max(step, Math.ceil(tallest / step) * step), lines = top / step, i;
    var names = rows.map(function (row) { return say(row[0]); });
    // rise: how far apart the lines of the scale are. slot: the room each name has. group: how much of it its bars fill.
    var rise = flat ? Math.max(plainWide(String(top)) + 10, Math.min(34, 260 / lines)) : Math.max(14, Math.min(26, 200 / lines));
    var slot = flat ? (many > 1 ? many * 15 + 14 : 34) :
      Math.max.apply(null, [many > 1 ? many * 20 + 16 : 44].concat(names.map(function (name) { return wideOf(name) + 14; })));
    var group = figure.joined ? slot : many > 1 ? slot - (flat ? 14 : 16) : slot * 0.62, bar = group / many;
    var high = lines * rise, wide = rows.length * slot;   // how long the scale is, and how long the side the names are on
    // A line of the graph, each end so far along the names and so far up the scale. A flat graph swaps the two.
    function line(css, along1, up1, along2, up2) {
      if (flat) { d.line(css, up1, along1, up2, along2); } else { d.line(css, along1, -up1, along2, -up2); }
    }
    for (i = 0; i <= lines; i++) {
      if (i) { line("grid", 0, i * rise, wide, i * rise); }
      if (flat) { d.text(String(i * step), i * rise, wide + 16); } else { d.text(String(i * step), -8, -i * rise, true); }
    }
    rows.forEach(function (row, n) {
      row.slice(1).forEach(function (count, k) {
        var size = count / step * rise, at = n * slot + (slot - group) / 2 + k * bar;
        if (!count) { return; }
        if (flat) { d.rect("column" + SERIES[k], 0, at, size, bar); } else { d.rect("column" + SERIES[k], at, -size, bar, size); }
      });
      if (names[n] === "") { return; }
      if (flat) { d.text(names[n], -8, n * slot + slot / 2, true); } else { d.text(names[n], n * slot + slot / 2, 16); }
    });
    line("axis", 0, 0, wide, 0);
    if (flat) { d.line("axis", 0, wide, high, wide); } else { d.line("axis", 0, 0, 0, -high); }
    var title = say(figure.title), axes = (figure.axes || []).map(say), legend = (figure.legend || []).map(say);
    var across = flat ? high : wide, roof = flat ? 0 : -high;   // how wide the bars' part is drawn, and where its top is
    if (title) { d.text(title, across / 2, roof - 20); }
    if (flat) {
      var widest = Math.max.apply(null, [0].concat(names.map(function (name) { return wideOf(name); })));
      if (axes[0]) { d.turned(axes[0], -8 - widest - 16, wide / 2); }
      if (axes[1]) { d.text(axes[1], high / 2, wide + 38); }
    } else {
      if (axes[0]) { d.text(axes[0], wide / 2, 38); }
      if (axes[1]) { d.turned(axes[1], -8 - plainWide(String(top)) - 16, -high / 2); }
    }
    legend.forEach(function (name, k) {
      var y = roof + 10 + k * 20;
      d.rect("column" + SERIES[k], across + 16, y - 5, 10, 10);
      d.text(name, across + 32 + wideOf(name) / 2, y);
    });
    var said = rows.map(function (row, n) { return (names[n] ? names[n] + " " : "") + row.slice(1).join(" and "); }).join(", ");
    return d.done("bar_graph", (title ? title + ": " : "") + (legend.length ? legend.join(" and ") + ": " : "") + said);
  }

  // The number line under a line plot and a box plot: {scale: [from, to], step}, with every step ticked and numbered.
  // Gives how long it is, and where a number lies on it.
  function scaled(d, figure) {
    var from = exact(figure.scale[0]), step = exact(figure.step === undefined ? 1 : figure.step);
    var start = from.toNumber(), span = number(figure.scale[1]) - start, count = Math.round(span / step.toNumber());
    var decimal = /\./.test([figure.step, figure.scale[0], figure.scale[1]].join(" ")), labels = [], i;
    for (i = 0; i <= count; i++) { labels.push(Core.show(from.add(step.mul(i)), decimal ? "decimal" : "mixed")); }
    var gap = Math.max.apply(null, [26, Math.min(46, 420 / count)].concat(labels.map(function (label) { return wideOf(label) + 8; })));
    var long = count * gap;
    d.line("axis", -18, 0, long + 18, 0);
    d.shape("arrow", [[-27, 0], [-17, -5], [-17, 5]]);
    d.shape("arrow", [[long + 27, 0], [long + 17, -5], [long + 17, 5]]);
    labels.forEach(function (label, n) {
      d.line("tick major", n * gap, -8, n * gap, 8);
      d.text(label, n * gap, 14 + halfOf(label));
    });
    return { long: long, at: function (value) { return (number(value) - start) / span * long; } };
  }

  // A box plot: {box_plot: [least, first quarter, median, third quarter, greatest], scale, step, title}. Over the
  // number line, a box from the first quarter to the third with a line at the median, and a whisker out to each end.
  function boxPlot(figure, rich, say) {
    var d = new Drawing(say.marked), line = scaled(d, figure), v = figure.box_plot.map(line.at), y = -36, half = 14, title = say(figure.title);
    d.line("whisker", v[0], y, v[1], y);
    d.line("whisker", v[3], y, v[4], y);
    d.line("whisker", v[0], y - 7, v[0], y + 7);
    d.line("whisker", v[4], y - 7, v[4], y + 7);
    d.rect("column", v[1], y - half, v[3] - v[1], 2 * half);
    d.line("median", v[2], y - half, v[2], y + half);
    if (title) { d.text(title, line.long / 2, y - half - 18); }
    return d.done("box_plot", (title ? title + ": " : "") + figure.box_plot.join(", "));
  }

  // A circle graph: {circle_graph: [[name, number], ...], numbers, title}. A circle cut into parts, each as large as
  // its number's share of the total, the first starting at the top and the rest following clockwise. Beside each
  // part is its name, and its number unless numbers is false. Each part has its own colour.
  var SHARES = ["blue", "yellow", "green", "orange", "purple", "pink", "red", "brown"];
  function circleGraph(figure, rich, say) {
    var d = new Drawing(say.marked), rows = figure.circle_graph, R = 70, total = sum(rows.map(function (row) { return row[1]; })), from = 0;
    function at(angle, reach) { return [reach * Math.sin(angle), -reach * Math.cos(angle)]; }
    d.room(-R, -R).room(R, R);
    var names = rows.map(function (row) { return (say(row[0]) + (figure.numbers === false ? "" : " " + row[1])).trim(); });
    rows.forEach(function (row, n) {
      var turn = row[1] / total * 2 * Math.PI, a = at(from, R), b = at(from + turn, R), middle = from + turn / 2, beside = at(middle, R + 12);
      d.parts.push('<path class="sector filled c-' + SHARES[n % SHARES.length] + '" d="M0 0 L' + r(a[0]) + " " + r(a[1]) + " A" + R + " " + R + " 0 " +
        (turn > Math.PI ? 1 : 0) + " 1 " + r(b[0]) + " " + r(b[1]) + ' Z"/>');
      if (names[n] !== "") { d.text(names[n], beside[0] + Math.sin(middle) * wideOf(names[n]) / 2, beside[1] - Math.cos(middle) * 8); }
      from += turn;
    });
    var title = say(figure.title);
    if (title) { d.text(title, 0, d.top - 16); }
    return d.done("circle_graph", (title ? title + ": " : "") + names.join(", "));
  }

  // A line plot: {line_plot: [values], scale: [from, to], step, title}. A number line with every step numbered, and
  // over it one mark for each value, stacked where a number comes more than once. With no values it keeps room
  // above the line for the student's own marks.
  function linePlot(figure, rich, say) {
    var d = new Drawing(say.marked), line = scaled(d, figure), long = line.long, stacks = {}, most = 0;
    figure.line_plot.forEach(function (value) {
      var x = line.at(value), place = String(r(x));
      var y = -20 - (stacks[place] || 0) * 16;
      stacks[place] = (stacks[place] || 0) + 1;
      most = Math.max(most, stacks[place]);
      d.room(x - 5, y - 5).room(x + 5, y + 5);
      d.parts.push('<path class="ex" d="M ' + r(x - 5) + " " + r(y - 5) + " L " + r(x + 5) + " " + r(y + 5) + " M " + r(x - 5) + " " + r(y + 5) + " L " + r(x + 5) + " " + r(y - 5) + '"/>');
    });
    var roof = -14 - (figure.line_plot.length ? most : 4) * 16, title = say(figure.title);
    d.room(0, roof);
    if (title) { d.text(title, long / 2, roof - 14); }
    return d.done("line_plot", (title ? title + ": " : "") + (figure.line_plot.join(", ") || figure.scale[0] + " – " + figure.scale[1]));
  }

  // A plane with two axes: {plane: [[x from, x to], [y from, y to]], step, points, segments, lines, curves, axes}.
  // A grid of squares, each one step of its axis, with the axes where 0 is, or along the left and bottom edges when
  // 0 is not on the plane. A line is drawn through its two points and on to the edges. A curve is a polynomial from
  // its numbers, the constant first, or straight pieces through its points, and no part of it leaves the plane.
  function plane(figure, rich, say) {
    var d = new Drawing(say.marked), xs = figure.plane[0], ys = figure.plane[1], steps = figure.step || [1, 1];
    var nx = (xs[1] - xs[0]) / steps[0], ny = (ys[1] - ys[0]) / steps[1], cell = Math.max(16, Math.min(26, 300 / Math.max(nx, ny)));
    var wide = nx * cell, high = ny * cell, i;
    function X(x) { return (number(x) - xs[0]) / steps[0] * cell; }
    function Y(y) { return -(number(y) - ys[0]) / steps[1] * cell; }
    for (i = 0; i <= nx; i++) { d.line("grid", i * cell, 0, i * cell, -high); }
    for (i = 0; i <= ny; i++) { d.line("grid", 0, -i * cell, wide, -i * cell); }
    // Where the axes lie: through 0 when it is on the plane, and along the nearest edge when it is not.
    var ax = X(Math.min(Math.max(0, xs[0]), xs[1])), ay = Y(Math.min(Math.max(0, ys[0]), ys[1]));
    var origin = xs[0] <= 0 && xs[1] >= 0 && ys[0] <= 0 && ys[1] >= 0;
    d.line("axis", xs[0] < 0 ? -12 : 0, ay, wide + 12, ay);
    d.line("axis", ax, ys[0] < 0 ? 12 : 0, ax, -high - 12);
    d.shape("arrow", [[wide + 21, ay], [wide + 11, ay - 5], [wide + 11, ay + 5]]);
    d.shape("arrow", [[ax, -high - 21], [ax - 5, -high - 11], [ax + 5, -high - 11]]);
    if (xs[0] < 0) { d.shape("arrow", [[-21, ay], [-11, ay - 5], [-11, ay + 5]]); }
    if (ys[0] < 0) { d.shape("arrow", [[ax, 21], [ax - 5, 11], [ax + 5, 11]]); }
    // The numbers along each axis, every one when they fit and every second or third when they would run together.
    function numbers(span, step, count, along) {
      var widest = Math.max(plainWide(String(span[0])), plainWide(String(span[1]))) * 6 / 14;
      var every = along ? Math.ceil((2 * widest + 4) / cell) : 1;
      for (var n = 0; n <= count; n++) {
        var value = span[0] + n * step, label = String(value), half = plainWide(label) * 6 / 14;
        if (value === 0 && origin) { continue; }
        if (Math.round(value / step) % every) { continue; }
        if (along) { d.small(label, n * cell, ay + 12); } else { d.small(label, ax - 6 - half, -n * cell); }
      }
      return widest;
    }
    numbers(xs, steps[0], nx, true);
    var beside = numbers(ys, steps[1], ny, false);
    if (origin) { d.small("0", ax - 8, ay + 12); }
    var names = figure.axes ? figure.axes.map(say) : ["x", "y"];
    if (names[0].length <= 2) { d.text(names[0], wide + 25 + wideOf(names[0]) / 2, ay); }
    else { d.text(names[0], wide / 2, Math.max(ay, 0) + 36); }
    if (names[1].length <= 2) { d.text(names[1], ax, -high - 31); }
    else { d.turned(names[1], Math.min(ax, 0) - 2 * beside - 22, -high / 2); }
    (figure.segments || []).forEach(function (row) { d.line("stroke", X(row[0]), Y(row[1]), X(row[2]), Y(row[3])); });
    (figure.lines || []).forEach(function (row) {
      // The part of the whole line that lies on the plane: from where it enters to where it leaves.
      var px = number(row[0]), py = number(row[1]), dx = number(row[2]) - px, dy = number(row[3]) - py, enter = -Infinity, leave = Infinity;
      [[dx, px, xs], [dy, py, ys]].forEach(function (side) {
        if (!side[0]) { return; }
        var t1 = (side[2][0] - side[1]) / side[0], t2 = (side[2][1] - side[1]) / side[0];
        enter = Math.max(enter, Math.min(t1, t2)); leave = Math.min(leave, Math.max(t1, t2));
      });
      if (!(enter < leave)) { return; }
      var a = [X(px + enter * dx), Y(py + enter * dy)], b = [X(px + leave * dx), Y(py + leave * dy)];
      var far = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / far, uy = (b[1] - a[1]) / far;
      d.line("graph", a[0], a[1], b[0], b[1]);
      d.shape("arrow graph-head", [b, [b[0] - 10 * ux - 4.5 * uy, b[1] - 10 * uy + 4.5 * ux], [b[0] - 10 * ux + 4.5 * uy, b[1] - 10 * uy - 4.5 * ux]]);
      d.shape("arrow graph-head", [a, [a[0] + 10 * ux - 4.5 * uy, a[1] + 10 * uy + 4.5 * ux], [a[0] + 10 * ux + 4.5 * uy, a[1] + 10 * uy - 4.5 * ux]]);
    });
    (figure.curves || []).forEach(function (curve) {
      var pairs = [], n;
      if (curve.through) { pairs = curve.through.map(function (point) { return [number(point[0]), number(point[1])]; }); }
      else {
        var terms = curve.poly.map(number);
        for (n = 0; n <= 160; n++) {
          var x = xs[0] + (xs[1] - xs[0]) * n / 160;
          pairs.push([x, terms.reduceRight(function (sum, term) { return sum * x + term; }, 0)]);
        }
      }
      // Pieces of the curve that lie on the plane. Where it crosses the top or the bottom edge, it stops on the edge.
      var path = [], pen = false;
      function inside(y) { return y >= ys[0] && y <= ys[1]; }
      function edge(p, q) {
        var limit = (inside(p[1]) ? q[1] : p[1]) > ys[1] ? ys[1] : ys[0], t = (limit - p[1]) / (q[1] - p[1]);
        return [p[0] + t * (q[0] - p[0]), limit];
      }
      function to(point) { path.push((pen ? "L " : "M ") + r(X(point[0])) + " " + r(Y(point[1]))); pen = true; }
      pairs.forEach(function (point, index) {
        var before = pairs[index - 1];
        if (!inside(point[1])) {
          if (before && inside(before[1])) { to(edge(before, point)); }
          pen = false;
          return;
        }
        if (before && !inside(before[1])) { to(edge(before, point)); }
        to(point);
      });
      if (path.length) { d.parts.push('<path class="graph" d="' + path.join(" ") + '"/>'); }
    });
    (figure.points || []).forEach(function (point) {
      var x = X(point[0]), y = Y(point[1]), name = say(point[2]);
      d.circle("point", x, y, 4);
      if (name !== "") { d.text(name, x + 8 + wideOf(name) / 2, y - 12); }
    });
    return d.done("plane", "x " + xs[0] + " – " + xs[1] + ", y " + ys[0] + " – " + ys[1]);
  }

  // A chart of numbers: {number_chart: [from, to], across, missing, shade}. The whole numbers in rows, ten to a row
  // unless across says otherwise: a hundred chart. A number in missing is left out for the student to write, and
  // one in shade has its square tinted, to show a pattern.
  function numberChart(figure) {
    var d = new Drawing(), from = figure.number_chart[0], to = figure.number_chart[1], across = figure.across || 10;
    var missing = figure.missing || [], shade = figure.shade || [], wide = 36, high = 30;
    for (var n = from; n <= to; n++) {
      var x = (n - from) % across * wide, y = Math.floor((n - from) / across) * high;
      d.rect("cell" + (shade.indexOf(n) >= 0 ? " on" : ""), x, y, wide, high);
      if (missing.indexOf(n) < 0) { d.text(String(n), x + wide / 2, y + high / 2); }
    }
    return d.done("number_chart", from + " – " + to);
  }

  // A protractor: {protractor: degrees, or [reading, reading], or "", from}. A half circle with a mark for every
  // degree and two scales numbered in tens: the inner one counts from the right end of the baseline and the outer one
  // from the left. On it are the two sides of the angle to read, from its middle point out past its edge, under the
  // numbers as on a clear protractor laid over an angle. from is the end of the baseline the angle opens from.
  function protractor(figure, rich, say) {
    var d = new Drawing(say.marked), R = 196, angle = figure.protractor, left = figure.from === "left", i;   // R: wide enough that 100 and 110 do not touch
    function at(degrees, reach) { var turn = degrees * Math.PI / 180; return [reach * Math.cos(turn), -reach * Math.sin(turn)]; }
    d.room(-R, -R).room(R, 16);
    d.parts.push('<path class="body" d="M' + -R + " 0 A" + R + " " + R + " 0 0 1 " + R + " 0 L" + R + " 16 L" + -R + ' 16 Z"/>');
    d.line("axis", -R, 0, R, 0);
    d.line("axis", 0, 0, 0, -14);
    for (i = 0; i <= 180; i++) {
      var a = at(i, R), b = at(i, R - (i % 10 === 0 ? 14 : i % 5 === 0 ? 10 : 6));
      d.line(i % 10 === 0 ? "tick major" : i % 5 === 0 ? "tick" : "tick fine", a[0], a[1], b[0], b[1]);
    }
    var readings = angle === "" ? [] : Array.isArray(angle) ? angle : [0, angle];
    readings.forEach(function (reading) {
      var end = at(left ? 180 - reading : reading, R + 24);
      d.line("ray", 0, 0, end[0], end[1]);
    });
    for (i = 0; i <= 180; i += 10) {
      var outer = at(i, R - 25), inner = at(i, R - 49), lift = i % 180 === 0 ? 9 : 0;   // the ends sit just above the baseline
      d.small(String(180 - i), outer[0], outer[1] - lift);
      d.small(String(i), inner[0], inner[1] - lift);
    }
    d.circle("dot", 0, 0, 2.6);
    return d.done("protractor", "protractor" + (readings.length ? ": " + readings.join(" and ") + (left ? ", from the left" : "") : ""));
  }

  // A solid: {solid: "cylinder", "cone", "sphere", "pyramid" or "prism", radius or diameter, height, slant, base,
  // length, unit}. Drawn in proportion from its measurements, as far as 5 to 2, with each written on it. An edge on
  // the far side is dashed, and so is a height that runs inside, which is measured beside the solid. A measurement
  // of "?" is the one the problem asks for: it is labelled "?" and drawn at a middling size.
  function solid(figure, rich, say) {
    var d = new Drawing(say.marked), kind = figure.solid, unit = say(figure.unit), said = [], BACK = [0.433, -0.25];
    function size(value) { return value !== undefined && value !== "?" ? number(value) : null; }
    function label(value) {
      var text = value === "?" ? "?" : String(value) + (unit ? " " + unit : "");
      said.push(text);
      return text;
    }
    function between(value, low, high) { return Math.max(low, Math.min(high, value)); }
    function path(css, text) { d.parts.push('<path class="' + css + '" d="' + text + '"/>'); }
    function edge(a, b) { d.line("edge", a[0], a[1], b[0], b[1]); }
    function hid(a, b) { d.line("hidden", a[0], a[1], b[0], b[1]); }
    // A round rim seen from above, in two halves: the near one plain, the far one dashed.
    function rim(y, rx, ry) {
      path("edge", "M" + r(-rx) + " " + r(y) + " A" + r(rx) + " " + r(ry) + " 0 0 0 " + r(rx) + " " + r(y));
      path("hidden", "M" + r(-rx) + " " + r(y) + " A" + r(rx) + " " + r(ry) + " 0 0 1 " + r(rx) + " " + r(y));
      d.room(-rx, y - ry).room(rx, y + ry);
    }
    // A label beside the middle of the line from a to b: on its right as you walk it (side 1), or its left (-1).
    function beside(a, b, text, side) {
      var dx = b[0] - a[0], dy = b[1] - a[1], long = Math.sqrt(dx * dx + dy * dy) || 1, nx = side * -dy / long, ny = side * dx / long;
      var away = 7 + Math.abs(nx) * wideOf(text) / 2 + Math.abs(ny) * halfOf(text);
      d.text(text, (a[0] + b[0]) / 2 + nx * away, (a[1] + b[1]) / 2 + ny * away);
    }
    // A measure beside the solid from one level to another, for a height that runs inside it: on its left (-1) or right (1).
    function measure(x, y1, y2, text, side) {
      d.line("measure", x, y1, x, y2);
      d.line("measure", x - 4, y1, x + 4, y1);
      d.line("measure", x - 4, y2, x + 4, y2);
      d.text(text, x + side * (8 + wideOf(text) / 2), (y1 + y2) / 2);
    }
    function done() { return d.done("solid", kind + ": " + said.join(", ")); }
    var whole = figure.diameter !== undefined, round = whole ? figure.diameter : figure.radius, text, u, h, w;

    if (kind === "sphere") {
      var R = 70, over = R * 0.3 + 12, reach = Math.sqrt(R * R - (over + 9) * (over + 9)) - 5;   // reach: how far right a label over the rim can end
      d.circle("body", 0, 0, R);
      rim(0, R, R * 0.3);
      d.line("edge", whole ? -R : 0, 0, R, 0);
      d.circle("dot", 0, 0, 2.2);
      text = label(round);
      d.text(text, whole ? 0 : Math.min(R / 2, reach - wideOf(text) / 2), -over);
      return done();
    }

    if (kind === "cylinder" || kind === "cone") {
      var D = size(round) === null ? null : size(round) * (whole ? 1 : 2), H = size(figure.height);
      D = D === null ? H * 0.8 : D;
      H = between(H === null ? D : H, D / 2.5, D * 2.5);
      u = 150 / Math.max(D, H); h = H * u;
      var rx = D * u / 2, ry = rx * 0.3;
      if (kind === "cylinder") {
        path("skin", "M" + r(-rx) + " " + r(-h) + " L" + r(-rx) + " 0 A" + r(rx) + " " + r(ry) + " 0 0 0 " + r(rx) + " 0 L" + r(rx) + " " + r(-h) + " Z");
        rim(0, rx, ry);
        d.line("edge", -rx, 0, -rx, -h);
        d.line("edge", rx, 0, rx, -h);
        d.parts.push('<ellipse class="body" cx="0" cy="' + r(-h) + '" rx="' + r(rx) + '" ry="' + r(ry) + '"/>');
        d.room(-rx, -h - ry);
        d.line("edge", whole ? -rx : 0, -h, rx, -h);
        d.circle("dot", 0, -h, 2.2);
        d.text(label(round), whole ? 0 : rx / 2, -h - ry - 12);
        text = label(figure.height);
        d.text(text, rx + 8 + wideOf(text) / 2, -h / 2);
        return done();
      }
      path("skin", "M" + r(-rx) + " 0 L0 " + r(-h) + " L" + r(rx) + " 0 A" + r(rx) + " " + r(ry) + " 0 0 1 " + r(-rx) + " 0 Z");
      rim(0, rx, ry);
      d.line("edge", -rx, 0, 0, -h);
      d.line("edge", rx, 0, 0, -h);
      d.line("hidden", 0, -h, 0, 0);
      d.line("hidden", whole ? -rx : 0, 0, rx, 0);
      path("corner", "M0 -8 L8 -8 L8 0");
      d.circle("dot", 0, 0, 2.2);
      d.text(label(round), whole ? 0 : rx / 2, ry + 12);
      measure(rx + 18, 0, -h, label(figure.height), 1);
      if (figure.slant !== undefined) { beside([-rx, 0], [0, -h], label(figure.slant), -1); }
      return done();
    }

    var front = Array.isArray(figure.base) ? figure.base[0] : figure.base, L = size(front), tall = size(figure.height);
    var A = [0, 0], B, M, back;
    if (kind === "pyramid") {
      var deep = Array.isArray(figure.base) ? figure.base[1] : front, W = size(deep);
      L = L === null ? (W === null ? tall : W) : L;
      W = between(W === null ? L : W, L / 2.5, L * 2.5);
      tall = between(tall === null ? Math.max(L, W) * 0.9 : tall, L / 2.5, L * 2.5);
      var names = [label(front)].concat(Array.isArray(figure.base) ? [label(deep)] : [], [label(figure.height)],
        figure.slant === undefined ? [] : [label(figure.slant)]);
      var slanted = figure.slant === undefined ? "" : names[names.length - 1];
      // With a slant height, the front face is drawn wide enough to write it beside its line.
      u = Math.max(150 / Math.max(L, tall), slanted ? (wideOf(slanted) + 12) / 0.34 / L : 0);
      w = L * u; h = tall * u; back = [W * u * BACK[0], W * u * BACK[1]];
      B = [w, 0]; M = [w / 2, 0];
      var C = [w + back[0], back[1]], far = [back[0], back[1]], middle = [(w + back[0]) / 2, back[1] / 2], tip = [middle[0], middle[1] - h];
      d.shape("skin", [A, B, C, tip]);
      hid(A, far); hid(far, C); hid(far, tip); hid(tip, middle);
      edge(A, B); edge(B, C); edge(A, tip); edge(B, tip); edge(C, tip);
      d.text(names[0], w / 2, 16);
      if (Array.isArray(figure.base)) { beside(B, C, names[1], 1); }
      measure(-18, middle[1], tip[1], names[names.length - (slanted ? 2 : 1)], -1);
      if (slanted) {
        d.line("slant", tip[0], tip[1], M[0], M[1]);
        var sx = M[0] + 0.3 * (tip[0] - M[0]) - 7 - wideOf(slanted) / 2, sy = 0.3 * tip[1];
        d.rect("skin", sx - wideOf(slanted) / 2 - 2, sy - halfOf(slanted) - 1, wideOf(slanted) + 4, 2 * halfOf(slanted) + 2);   // hides a far edge behind the label
        d.text(slanted, sx, sy);
      }
      return done();
    }

    // A prism on a triangle: the triangle in front, and its length running back.
    var long = size(figure.length);
    L = L === null ? (tall === null ? long : tall) : L;
    tall = between(tall === null ? L : tall, L * 0.4, L * 2.5);
    long = between(long === null ? L * 1.5 : long, L / 2.5, L * 3);
    u = 150 / Math.max(L, tall); w = L * u; h = tall * u; back = [long * u * BACK[0], long * u * BACK[1]];
    B = [w, 0]; M = [w / 2, 0];
    var T = [w / 2, -h], A2 = [back[0], back[1]], B2 = [w + back[0], back[1]], T2 = [w / 2 + back[0], back[1] - h];
    d.shape("skin", [A, B, B2, T2, T]);
    hid(A, A2); hid(A2, B2); hid(A2, T2); hid(T, M);
    edge(A, B); edge(B, T); edge(T, A); edge(B, B2); edge(T, T2); edge(B2, T2);
    d.text(label(front), w / 2, 16);
    measure(-18, 0, -h, label(figure.height), -1);
    beside(B, B2, label(figure.length), 1);
    return done();
  }

  var DRAW = { shape: shape, line: numberLine, strip: strip, shaded: shaded, table: table,
    objects: objects, ten_frame: tenFrame, blocks: blocks, bond: bond, tally: tally, pictograph: pictograph,
    clock: clock, money: money, ruler: ruler, five_frame: fiveFrame, card: card, path: path, pick: pick, match: match, pattern: pattern, scene: scene, spinner: spinner,
    bar_graph: barGraph, line_plot: linePlot, plane: plane, number_chart: numberChart, circle_graph: circleGraph, box_plot: boxPlot,
    protractor: protractor, solid: solid };
  var KINDS = Object.keys(DRAW);
  // Which kind of picture a figure asks for: the first of the kinds it has a setting for.
  function kindOf(figure) {
    for (var i = 0; i < KINDS.length; i++) {
      if (figure && figure[KINDS[i]] !== undefined) { return KINDS[i]; }
    }
    return null;
  }

  // The picture a figure asks for, or null when it asks for none of these. languages: the one or two the sheet is in.
  // A label given in each language, as {en: "cups", es: "tazas"}, prints in the sheet's own, or in both with a stroke between.
  // answer: on a key, the checked answer as the key prints it. It goes wherever a label has {}, and that label is marked.
  function draw(figure, rich, languages, answer) {
    var kind = kindOf(figure);
    return kind ? DRAW[kind](figure, rich || esc, sayIn(languages, answer)) : null;
  }
  // How a label is said on a sheet in these languages, with the checked answer wherever a key's label has {}.
  function sayIn(languages, answer) {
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
    // The checked answer itself, for a picture the child answers on: the key marks it on the picture.
    say.answer = answer;
    return say;
  }
  // One piece to print and cut out, or to use whole: a thing by name, a numeral, a word ({label: ...}) or any
  // picture. A thing, a numeral and a word are drawn in a card's worth of room, so that cards of them are one size.
  var CARD = [110, 80];
  function piece(what, rich, languages) {
    if (what && typeof what === "object" && what.label === undefined) { return draw(what, rich, languages); }
    var d = new Drawing(), say = sayIn(languages);
    d.room(-CARD[0] / 2, -CARD[1] / 2).room(CARD[0] / 2, CARD[1] / 2);
    if (typeof what === "object") { d.numeral(say(what.label), 0, 0); }
    else { itemOf(what, rich || esc, say, 1, null).draw(d, 0, 0); }
    return d.done("piece", typeof what === "object" ? say(what.label) : String(what));
  }

  // The styles for these pictures, each line scoped to the sheet by web/pages.js.
  var CSS = [
    ".figure { display: block; height: auto; max-width: 100%; }",
    ".figure line, .figure polygon, .figure path, .figure rect, .figure circle, .figure ellipse { stroke: var(--ink); stroke-width: 1.6;",
    "  stroke-linejoin: round; stroke-linecap: round; }",
    // A shape is hollow unless a rule below fills it by its class, or it carries a fill of its own. :where keeps this
    // rule as weak as a bare element name, so every one of those rules outranks it.
    ".figure line, .figure polygon, .figure path:where(:not([fill])), .figure rect:where(:not([fill])), .figure circle:where(:not([fill])), .figure ellipse:where(:not([fill])) { fill: none; }",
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
    ".figure text.small { font-size: 12px; }",
    // A thing takes the colour it is named with (--paint), and the sheet's own tint when it is named with none.
    ".figure .thing, .figure .counter, .figure .measure { fill: var(--paint, color-mix(in srgb, var(--accent) 38%, #FFFFFF)); }",
    ".figure .thing .m { fill: var(--paint); }",
    ".figure .thing .l { fill: color-mix(in srgb, var(--paint) 52%, #FFFFFF); }",
    ".figure .thing .h { fill: color-mix(in srgb, var(--paint) 76%, var(--ink)); }",
    ".figure .thing .w { fill: #FFFFFF; }",
    ".figure .thing .k { fill: var(--ink); stroke-width: 1; }",
    ".figure .thing .s { stroke-width: 1.3; }",
    ".figure .thing .dash { stroke-dasharray: 2.2 2.2; }",
    ".figure .thing .soft { stroke: none; }",
    ".figure .thing .thin { stroke-width: .9; }",
    ".figure .c-black .k { fill: #FFFFFF; stroke: #FFFFFF; }",
    ".figure .c-black .s { stroke: #FFFFFF; }",
    ".figure .counter.second { fill: #FFFFFF; stroke-width: 2.2; }",
    ".figure .cross { stroke-width: 2.2; }",
    ".figure .cell { fill: #FFFFFF; stroke-width: 1.2; }",
    ".figure .frame { stroke-width: 2.4; }",
    ".figure .block { fill: color-mix(in srgb, var(--accent) 16%, #FFFFFF); stroke-width: 1.3; }",
    ".figure .unit { stroke-width: .6; }",
    ".figure .bond, .figure .chart, .figure .face { fill: #FFFFFF; }",
    ".figure .rule { stroke-width: 1.1; }",
    ".figure .tally { stroke-width: 2; }",
    ".figure .hand.hour { stroke-width: 4.6; }",
    ".figure .hand.minute { stroke-width: 2.4; }",
    ".figure .pin { fill: var(--ink); }",
    ".figure .coin { fill: #E6E8EB; }",
    ".figure .coin.copper { fill: #E8BE9D; }",
    ".figure .bill { fill: #DDEBDC; }",
    ".figure .bill-edge { stroke-width: .9; }",
    ".figure .ruler { fill: #FBF3D0; }",
    ".figure text.numeral { font-size: 40px; }",
    ".figure .card { fill: #FFFFFF; stroke-width: 2; }",
    ".figure .step { fill: #FFFFFF; }",
    ".figure .place { stroke: none; }",
    ".figure .dot { fill: var(--ink); }",
    ".figure .ring, .figure .join, .figure .strike { stroke: var(--accent); stroke-width: 3.2; }",
    ".figure .write { fill: #FFFFFF; stroke-width: 2; }",
    ".figure .sector { fill: var(--paint, #FFFFFF); stroke-width: 2; }",
    ".figure .column { fill: color-mix(in srgb, var(--accent) 38%, #FFFFFF); stroke-width: 1.4; }",
    ".figure .column.second { fill: color-mix(in srgb, var(--accent) 78%, #FFFFFF); }",
    ".figure .column.third { fill: #FFFFFF; }",
    ".figure .heavy { stroke: var(--accent); stroke-width: 4.6; }",
    ".figure .heavy-head { fill: var(--accent); stroke: var(--accent); }",
    ".figure .end { fill: var(--accent); stroke: var(--accent); stroke-width: 2.4; }",
    ".figure .end.open { fill: #FFFFFF; }",
    ".figure .body, .figure .skin { fill: color-mix(in srgb, var(--accent) 8%, #FFFFFF); }",
    ".figure .skin { stroke: none; }",
    ".figure .hidden { stroke-width: 1.2; stroke-dasharray: 3 4; }",
    ".figure .measure, .figure .slant { stroke-width: 1.1; }",
    ".figure .tick.fine { stroke-width: .7; }",
    ".figure .ray { stroke: var(--accent); stroke-width: 2.4; }",
    // The numbers on a protractor stay readable where a side of the angle runs under them.
    ".figure-protractor text.small { paint-order: stroke; stroke: #FFFFFF; stroke-width: 3px; stroke-linejoin: round; }",
    ".figure .ex { stroke-width: 2; }",
    ".figure .median { stroke-width: 2.6; }",
    ".figure .graph { stroke: var(--accent); stroke-width: 2.2; }",
    // The numbers along the axes of a plane stay readable where a grid line or a curve runs behind them.
    ".figure-plane text.small { paint-order: stroke; stroke: #FFFFFF; stroke-width: 3px; stroke-linejoin: round; }",
    ".figure .graph-head { fill: var(--accent); stroke: var(--accent); }",
    ".figure .cell.on { fill: color-mix(in srgb, var(--accent) 30%, #FFFFFF); }",
    ".figure .filled { fill: color-mix(in srgb, var(--paint) 55%, #FFFFFF); }",
    ".figure .arc, .figure .corner { stroke-width: 1.3; }",
    // A thing to colour in is drawn with no colour of its own, whatever it is named with.
    ".figure .thing.plain, .figure .plain .m, .figure .plain .l, .figure .plain .h, .figure .plain .hx { fill: #FFFFFF; }",
    ".figure .plain .soft { display: none; }",
    ".figure .plain .k { fill: var(--ink); stroke: var(--ink); }",
    ".figure .plain .s { stroke: var(--ink); }",
    ".figure .blank { fill: #FFFFFF; stroke-width: 1.4; stroke-dasharray: 5 4; }",
    ".figure .blank.checked { stroke: var(--accent); stroke-width: 2.4; stroke-dasharray: none; }",
    "table.figure { border-collapse: collapse; align-self: flex-start; }",
    "table.figure th, table.figure td { border: 1.5px solid var(--ink); padding: .04in .14in; min-width: .55in; height: .34in; text-align: center; }",
    "table.figure th { background: var(--tint); font-weight: 600; }",
    "table.figure .checked { color: var(--accent); font-weight: 600; }"
  ].concat(Object.keys(COLOURS).map(function (name) { return ".figure .c-" + name + " { --paint: " + COLOURS[name] + "; }"; }));

  // Whether a child answers on this picture, so that the key marks the checked answer on it: things to pick from,
  // rows to match and a pattern always, and objects or a scene when the picture says how to mark them.
  function answeredOn(figure) {
    var kind = kindOf(figure);
    return kind === "pick" || kind === "match" || kind === "pattern" || ((kind === "objects" || kind === "scene") && figure.mark !== undefined);
  }
  // Whether that answer is places in the picture, "1, 3", or a number by each thing: it says nothing printed on its
  // own, so the key shows it on the picture only. How many to mark (any) is a number, and a pattern's answer a thing.
  function placed(figure) { return answeredOn(figure) && kindOf(figure) !== "pattern" && !figure.any; }
  return { draw: draw, piece: piece, own: own, KINDS: KINDS, answeredOn: answeredOn, placed: placed, WAYS: WAYS, PAINTS: Object.keys(PAINT), THINGS: THINGS, COLOURS: Object.keys(COLOURS), SIZES: Object.keys(SIZES), COINS: Object.keys(COINS), CSS: CSS };
});

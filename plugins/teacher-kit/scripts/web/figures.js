// Pictures for a problem, drawn from the numbers a pack gives: a flat shape, a number line, a strip diagram, a shaded
// fraction and a table; and the pictures of the early years: objects to count, a ten frame, base-ten blocks, a number
// bond, tally marks, a pictograph, a clock, money and a ruler; pictures a child answers on, by marking things,
// joining two rows or carrying a pattern on; a scene, where things and geometry are set down wherever the pack
// says; a spinner; graphs drawn from data: a bar graph, a line plot, a circle graph, a box plot, a plane with
// axes and a chart of numbers; a protractor; solids drawn from their measurements; and diagrams of structure:
// a network, a Venn diagram, chips and algebra tiles, a tree, a mapping, a machine, a circuit and bricks. piece() draws one thing to print and cut out. (web/pages.js draws the box.) No one draws them by hand,
// so a picture cannot disagree with its problem. Each comes back as { html, wide }: a wide picture goes above the
// space to work in, a narrow one beside it.
// Runs in the page and under Node (for tests).
(function (root, factory) {
  var api = factory(root.KitCore || (typeof require === "function" ? require("./core.js") : null),
                    root.KitThemes || (typeof require === "function" ? require("./themes.js") : null));
  if (typeof module === "object" && module.exports) { module.exports = api; }
  root.KitFigures = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function (Core, Themes) {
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

  // A number the kit writes on a picture, a tick's 2.5 or a ruler's 12, written the way the sheet writes numbers.
  // Words are left as the pack wrote them.
  var MARKS = null, NUMBER = /^[+\-−]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?[%°]?$/;
  function local(label) { label = String(label); return MARKS && NUMBER.test(label) ? Core.localMarks(label, MARKS) : label; }
  // A label as it is drawn. Nothing typesets a picture's type, so math written in LaTeX is drawn with its signs:
  // x^{2} is x² and \sqrt{3}/2 is √3/2.
  function drawn(label) { return Core.labelMath(String(label)); }

  // A drawing in progress: its parts, and the room they take, so the picture is cut to fit everything in it.
  // marked: the labels that hold the checked answer, on a key's picture. They are drawn to stand out.
  function Drawing(marked) {
    this.parts = []; this.marked = marked || {}; this.colours = {};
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
    var mark = this.marked[String(label)] ? " checked" : "";
    label = drawn(label);
    // A name is drawn in one line, so a fraction in it is measured as it is written: 1/8 beside a scale.
    var m = name ? null : FRACTION.exec(label), wide = name ? plainWide(label) : wideOf(label), half = name ? 8 : halfOf(label), left = name ? x - wide : x - wide / 2;
    function css(names) { return (names + mark).trim() ? ' class="' + (names + mark).trim() + '"' : ""; }
    this.room(left, y - half).room(left + wide, y + half);
    if (!m) {
      this.parts.push("<text" + css(name ? "name" : "") + ' x="' + r(x) + '" y="' + r(y + 5) + '">' + esc(local(label)) + "</text>");
      return;
    }
    var lead = m[1] + (m[2] || ""), stack = Math.max(m[3].length, m[4].length) * CHAR + 4;
    var middle = left + wide - stack / 2;
    if (lead) { this.parts.push("<text" + css("") + ' x="' + r(left + plainWide(lead) / 2) + '" y="' + r(y + 5) + '">' + esc(local(lead)) + "</text>"); }
    this.parts.push("<text" + css("digit") + ' x="' + r(middle) + '" y="' + r(y - 4) + '">' + local(m[3]) + "</text>" +
      "<line" + css("bar") + ' x1="' + r(middle - stack / 2) + '" y1="' + r(y + 1) + '" x2="' + r(middle + stack / 2) + '" y2="' + r(y + 1) + '"/>' +
      "<text" + css("digit") + ' x="' + r(middle) + '" y="' + r(y + 15) + '">' + local(m[4]) + "</text>");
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
    label = drawn(label);
    var half = plainWide(label) * 6 / 14;
    this.room(x - half, y - 7).room(x + half, y + 7);
    this.parts.push('<text class="small" x="' + r(x) + '" y="' + r(y + 4.5) + '">' + esc(local(label)) + "</text>");
  };
  // A label turned to read up the page, centred on (x, y): the name of a scale, beside it.
  Drawing.prototype.turned = function (label, x, y) {
    label = drawn(label);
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
    this.parts.push('<text class="numeral" x="' + r(x) + '" y="' + r(y + 14.5) + '">' + esc(local(label)) + "</text>");
  };
  // Another drawing set down inside this one, its middle on (x, y): a group to count as one of the things to pick.
  // scale: how many times its own size to draw it, where that is not 1.
  Drawing.prototype.inset = function (inner, x, y, scale) {
    var b = inner.box, s = scale || 1, self = this;
    (inner.colours || []).forEach(function (colour) { self.colours[colour] = true; });
    this.room(x - b[2] * s / 2, y - b[3] * s / 2).room(x + b[2] * s / 2, y + b[3] * s / 2);
    this.parts.push('<g transform="translate(' + r(x - (b[0] + b[2] / 2) * s) + " " + r(y - (b[1] + b[3] / 2) * s) + ")" + (s === 1 ? "" : " scale(" + Math.round(s * 1000) / 1000 + ")") + '">' + inner.parts + "</g>");
  };
  // box and parts: where the drawing lies and what is in it, for a picture that holds this one.
  Drawing.prototype.done = function (kind, label) {
    var pad = 4, wide = this.right - this.left + 2 * pad, tall = this.bottom - this.top + 2 * pad;
    return { wide: wide > WIDE, box: [this.left - pad, this.top - pad, wide, tall], parts: this.parts.join(""), colours: Object.keys(this.colours),
      html: '<svg class="figure figure-' + kind + '" viewBox="' +
      [r(this.left - pad), r(this.top - pad), r(wide), r(tall)].join(" ") + '" width="' + r(wide * INCH) +
      'in" role="img" aria-label="' + esc(drawn(label)) + '">' + this.parts.join("") + "</svg>" };
  };

  // A regular polygon by name stands on one side, each side 4 units long.
  var REGULAR_SIDES = { triangle: 3, "equilateral triangle": 3, square: 4, pentagon: 5, hexagon: 6, heptagon: 7, octagon: 8, nonagon: 9, decagon: 10,
    hendecagon: 11, dodecagon: 12 };
  function regularCorners(name) {
    var n = REGULAR_SIDES[String(name).trim().toLowerCase().replace(/^regular /, "")] || 4, reach = 2 / Math.sin(Math.PI / n), out = [];
    for (var k = 0; k < n; k++) {
      var angle = -Math.PI / 2 - Math.PI / n + 2 * Math.PI * k / n;
      out.push([Math.round(reach * Math.cos(angle) * 1e6) / 1e6, Math.round((reach * Math.sin(angle) + reach * Math.cos(Math.PI / n)) * 1e6) / 1e6]);
    }
    return out;
  }
  // The lines of symmetry of a shape, each a point on it and its direction: worked out exactly by the kit for a shape
  // through its corners, and through the middle for a regular one.
  function mirrorLines(figure, corners) {
    if (typeof figure.shape !== "string") { try { return Core.diagram.shapeLines(figure) || []; } catch (error) { return []; } }
    // Through the middle and each corner, and through the middle and the middle of each side: n lines in all.
    var n = corners.length, middle = [0, 0], out = [], seen = {}, half = Math.round(Math.PI * 1e4);
    corners.forEach(function (c) { middle[0] += c[0] / n; middle[1] += c[1] / n; });
    corners.forEach(function (a, k) {
      var b = corners[(k + 1) % n];
      [[a[0] - middle[0], a[1] - middle[1]], [(a[0] + b[0]) / 2 - middle[0], (a[1] + b[1]) / 2 - middle[1]]].forEach(function (way) {
        var angle = Math.round(((Math.atan2(way[1], way[0]) % Math.PI) + Math.PI) % Math.PI * 1e4) % half;
        if (!seen[angle]) { seen[angle] = true; out.push([middle, way]); }
      });
    });
    return out;
  }
  // A flat shape: {shape: [[across, up], ...], grid, sides, dashed, symmetry}. grid puts it on unit squares to count.
  // sides labels each side in turn from the first corner. dashed adds lines such as a height: [across, up, across, up, label].
  // shape = "hexagon" is a regular one. symmetry = true draws its lines of symmetry, worked out by the kit.
  function shape(figure, rich, say) {
    var corners = typeof figure.shape === "string" ? regularCorners(figure.shape) : figure.shape, dashed = figure.dashed || [], d = new Drawing(say.marked), i;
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
    var open = figure.open === true, drawnAt = corners.map(function (c) { return [X(c[0]), Y(c[1])]; });
    if (figure.curved === true) {
      // A curve through every corner in turn, bending as it goes: closed, it comes back to where it began.
      var count = drawnAt.length, curve = "M " + r(drawnAt[0][0]) + " " + r(drawnAt[0][1]);
      for (i = 0; i < (open ? count - 1 : count); i++) {
        var p0 = drawnAt[open ? Math.max(0, i - 1) : (i - 1 + count) % count], p1 = drawnAt[i % count], p2 = drawnAt[open ? i + 1 : (i + 1) % count],
          p3 = drawnAt[open ? Math.min(count - 1, i + 2) : (i + 2) % count];
        curve += " C " + r(p1[0] + (p2[0] - p0[0]) / 6) + " " + r(p1[1] + (p2[1] - p0[1]) / 6) + " " + r(p2[0] - (p3[0] - p1[0]) / 6) + " " + r(p2[1] - (p3[1] - p1[1]) / 6) + " " + r(p2[0]) + " " + r(p2[1]);
      }
      drawnAt.forEach(function (c) { d.room(c[0] - 14, c[1] - 14).room(c[0] + 14, c[1] + 14); });
      d.parts.push('<path class="' + (open ? "open-line" : "outline") + '" d="' + curve + (open ? "" : " Z") + '"/>');
    } else if (open) {
      drawnAt.forEach(function (c) { d.room(c[0], c[1]); });
      d.parts.push('<path class="open-line" d="M ' + drawnAt.map(function (c) { return r(c[0]) + " " + r(c[1]); }).join(" L ") + '"/>');
    } else { d.shape("outline", drawnAt); }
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
    (figure.sides || []).forEach(function (label, n) { if (!(open && n === corners.length - 1)) { beside(corners[n], corners[(n + 1) % corners.length], label, turn > 0 ? 1 : -1); } });
    dashed.forEach(function (l) {
      d.line("dashed", X(l[0]), Y(l[1]), X(l[2]), Y(l[3]));
      beside([l[0], l[1]], [l[2], l[3]], l[4], 1);
    });
    // Each line of symmetry runs across the shape from edge to edge, and a little past it.
    if (figure.symmetry === true && !open) {
      mirrorLines(figure, corners).forEach(function (line) {
        var at = line[0], along = line[1], low = Infinity, high = -Infinity;
        corners.forEach(function (a, n) {
          var b = corners[(n + 1) % corners.length], e = [b[0] - a[0], b[1] - a[1]], cross = along[0] * e[1] - along[1] * e[0];
          if (Math.abs(cross) < 1e-12) { return; }
          var t = ((a[0] - at[0]) * e[1] - (a[1] - at[1]) * e[0]) / cross, s = ((a[0] - at[0]) * along[1] - (a[1] - at[1]) * along[0]) / cross;
          if (s > -1e-9 && s < 1 + 1e-9) { low = Math.min(low, t); high = Math.max(high, t); }
        });
        if (!(high > low)) { return; }
        var more = (high - low) * 0.12;
        d.line("mirror checked", X(at[0] + along[0] * (low - more)), Y(at[1] + along[1] * (low - more)), X(at[0] + along[0] * (high + more)), Y(at[1] + along[1] * (high + more)));
      });
    }
    var labels = (figure.sides || []).concat(dashed.map(function (l) { return l[4]; })).map(say).filter(Boolean);
    return d.done("shape", labels.length ? labels.join(", ") : typeof figure.shape === "string" ? figure.shape : corners.map(function (c) { return "(" + c[0] + ", " + c[1] + ")"; }).join(" "));
  }

  var CLOCK = /^(\d{1,2}):([0-5]\d)$/;
  // The numbers of a number line. A line whose two ends are times of day, "9:45" to "11:20", counts in minutes and
  // prints each tick as a time: on a 12-hour clock a time written as earlier than the start is after it, past
  // noon, and "13:05" or "09:45" at an end makes the line a 24-hour one.
  function lineScale(figure) {
    var a = figure.line[0], b = figure.line[1];
    var timed = typeof a === "string" && typeof b === "string" && CLOCK.test(a.trim()) && CLOCK.test(b.trim());
    if (!timed) { return { timed: false, value: exact }; }
    var whole = [a, b].some(function (text) { var hour = CLOCK.exec(text.trim())[1]; return Number(hour) === 0 || Number(hour) > 12 || /^0\d/.test(hour); });
    function raw(text) {
      var m = CLOCK.exec(String(text).trim());
      return m ? (whole ? Number(m[1]) : Number(m[1]) % 12) * 60 + Number(m[2]) : 0;
    }
    var first = raw(a);
    function minutes(text) {
      var m = raw(text);
      if (!whole) { while (m < first) { m += 720; } }
      return m;
    }
    return { timed: true, value: function (text) { return exact(String(minutes(text))); }, show: function (value) {
      var m = Math.round(value.toNumber()), hour = Math.floor(m / 60);
      return (whole ? hour % 24 : hour % 12 === 0 ? 12 : hour % 12) + ":" + String(m % 60).padStart(2, "0");
    } };
  }
  // A number line: {line: [from, to], step, labels, points, hops, shade, unit, upright, double, double_labels, names,
  // blank, double_blank}. A tick at every step; labels lists the numbers to print, or is "all". unit goes with every
  // number the kit prints, "$" before it. upright stands the line on end, as a thermometer or a depth. double is the
  // two ends of a second scale that counts along the same ticks, as a double number line does, with names for the
  // two. blank and double_blank leave a box where a number goes, which the key fills in.
  function numberLine(figure, rich, say) {
    var scale = lineScale(figure), from = scale.value(figure.line[0]), step = exact(figure.step === undefined ? (scale.timed ? 5 : 1) : figure.step);
    var start = from.toNumber(), span = scale.value(figure.line[1]).toNumber() - start, count = Math.round(span / step.toNumber());
    var upright = figure.upright === true, double = Array.isArray(figure.double) && !upright;
    var d = new Drawing(say.marked), i;
    var unit = typeof figure.unit === "string" ? figure.unit : "", key = say.answer !== undefined;
    var decimal = /\./.test([figure.step, figure.line[0], figure.line[1]].join(" "));
    // A number the kit prints, with its unit: money as money.
    function numbered(value, dotted, sign) {
      var below = value.toNumber() < 0, size = below ? value.mul(-1) : value;
      var text = sign === "$" ? Core.show(size, "money") : Core.show(size, dotted ? "decimal" : "mixed") + sign;
      return (below ? "-" : "") + (sign === "$" && !dotted ? text.replace(/\.00$/, "") : text);
    }
    function printed(value) { return scale.timed ? scale.show(value) : numbered(value, decimal, unit); }
    // Each label with where it stands along the line. A label the pack lists is printed as it is written, and never
    // read back as a number: 10,000 is printed with a comma, which is not how a number is written in a pack. With
    // a unit, the kit writes the number and its unit.
    var labels = [], every = [], room = 0;
    if (figure.labels === "all") {
      for (i = 0; i <= count; i++) { every.push({ text: printed(from.add(step.mul(i))), value: from.add(step.mul(i)) }); }
      // The room a number needs: half of it and half of the next one, and a gap.
      room = upright ? 17 : Math.max.apply(null, every.slice(1).map(function (label, n) { return (wideOf(label.text) + wideOf(every[n].text)) / 2 + 6; }));
    }
    // A line whose every tick has a number is as long as its numbers need, up to the width of the page.
    var long = upright ? Math.max(200, Math.min(380, count * 24)) : Math.max(300, Math.min(500, count * Math.max(30, room)));
    function T(value) { return r((scale.value(value).toNumber() - start) / span * long); }
    if (figure.labels === "all") {
      every.forEach(function (label, n) { label.at = r(n / count * long); });
      // Where the numbers would still run into one another they thin out to every second, fifth or tenth tick,
      // counted from 0 (every quarter or half hour on a line of times). The two ends keep theirs.
      var pitch = long / count, thin = (scale.timed ? [1, 2, 3, 6, 12] : [1, 2, 5, 10, 20]).filter(function (k) { return k * pitch >= room; })[0] || (scale.timed ? 12 : 20);
      labels = thin === 1 ? every : every.filter(function (label, n) {
        if (n === 0 || n === count) { return true; }
        return label.value.div(step.mul(thin)).d === 1n && label.at >= room && long - label.at >= room;
      });
    } else {
      labels = (figure.labels || figure.line).map(function (label) { return { text: unit ? printed(scale.value(label)) : String(label), at: T(label) }; });
    }
    // A number left for the student is a box at its tick. The key writes the number in it.
    var blanks = (figure.blank || []).map(function (one) { return { text: printed(scale.value(one)), at: T(one) }; });
    function boxWide(blank) { return Math.max(30, plainWide(blank.text) + 12); }
    labels = labels.filter(function (label) {
      return !blanks.some(function (blank) { return blank.at === label.at || (!upright && Math.abs(blank.at - label.at) < (boxWide(blank) + wideOf(label.text)) / 2 + 4); });
    });
    function box(blank, x, y) {
      var wide = Math.max(30, plainWide(blank.text) + 12);
      d.rect("blank", x - wide / 2, y - 12, wide, 24, 4);
      if (key) { d.parts.push('<text class="checked" x="' + r(x) + '" y="' + r(y + 5) + '">' + esc(local(blank.text)) + "</text>"); }
    }
    if (upright) { return uprightLine(figure, say, d, { long: long, count: count, labels: labels, blanks: blanks, T: T, box: box }); }
    var marked = labels.concat(blanks).map(function (label) { return label.at; });
    function rail(y, side) {
      d.line("axis", -18, y, long + 18, y);
      d.shape("arrow", [[-27, y], [-17, y - 5], [-17, y + 5]]);
      d.shape("arrow", [[long + 27, y], [long + 17, y - 5], [long + 17, y + 5]]);
      for (i = 0; i <= count; i++) {
        var x = r(i / count * long), major = side.indexOf(x) >= 0;
        d.line(major ? "tick major" : "tick", x, y - (major ? 8 : 5), x, y + (major ? 8 : 5));
      }
    }
    if (double) {
      // Two scales on the same ticks: the first above its line and the second under its own, a name before each.
      var low = exact(figure.double[0]), reach = exact(figure.double[1]).sub(low), by = reach.div(count), gap = 44;
      var names = Array.isArray(figure.names) ? figure.names : [];
      var dotted = /\./.test(figure.double.concat(Array.isArray(figure.double_labels) ? figure.double_labels : []).join(" "));
      var sign = typeof figure.double_unit === "string" ? figure.double_unit : "";
      var second = function (value) { return r(exact(value).sub(low).toNumber() / reach.toNumber() * long); };
      var under = [];
      if (figure.double_labels === "all") {
        for (i = 0; i <= count; i++) { under.push({ text: numbered(low.add(by.mul(i)), dotted, sign), at: r(i / count * long) }); }
      } else {
        under = (figure.double_labels || figure.double).map(function (label) { return { text: sign ? numbered(exact(label), dotted, sign) : String(label), at: second(label) }; });
      }
      var holes = (figure.double_blank || []).map(function (one) { return { text: numbered(exact(one), dotted, sign), at: second(one) }; });
      under = under.filter(function (label) {
        return !holes.some(function (blank) { return blank.at === label.at || Math.abs(blank.at - label.at) < (boxWide(blank) + wideOf(label.text)) / 2 + 4; });
      });
      rail(0, marked);
      rail(gap, under.concat(holes).map(function (label) { return label.at; }));
      labels.forEach(function (label) { d.text(label.text, label.at, -14 - halfOf(label.text)); });
      blanks.forEach(function (blank) { box(blank, blank.at, -24); });
      under.forEach(function (label) { d.text(label.text, label.at, gap + 14 + halfOf(label.text)); });
      holes.forEach(function (blank) { box(blank, blank.at, gap + 24); });
      names.forEach(function (name, n) { if (say(name) !== "") { d.text(say(name), -36, n ? gap : 0, true); } });
      return d.done("line", figure.line[0] + " – " + figure.line[1] + "; " + figure.double[0] + " – " + figure.double[1] + lineSaid(figure, say));
    }
    rail(0, marked);
    labels.forEach(function (label) { d.text(label.text, label.at, 14 + halfOf(label.text)); });
    blanks.forEach(function (blank) { box(blank, blank.at, 24); });
    // Parts of the line drawn heavy, as for an inequality. A ray runs on to the arrowhead at its end of the line. An
    // end that is not part of it is a hollow dot.
    (figure.shade || []).forEach(function (part) {
      // Every number: the whole line, on to the arrowhead at each end.
      if (part[0] === "all") {
        d.line("heavy", -18, 0, long + 18, 0);
        d.shape("arrow heavy-head", [[-27, 0], [-17, -5], [-17, 5]]);
        d.shape("arrow heavy-head", [[long + 27, 0], [long + 17, -5], [long + 17, 5]]);
        return;
      }
      var ray = part[1] === "left" || part[1] === "right", a = T(part[0]), b = ray ? (part[1] === "left" ? -18 : long + 18) : T(part[1]);
      d.line("heavy", a, 0, b, 0);
      if (ray) { d.shape("arrow heavy-head", part[1] === "left" ? [[-27, 0], [-17, -5], [-17, 5]] : [[long + 27, 0], [long + 17, -5], [long + 17, 5]]); }
      (ray ? [a] : [a, b]).forEach(function (x, n) { d.circle("end" + (part[2 + n] === "open" ? " open" : ""), x, 0, 5.5); });
    });
    var foot = -4;   // where a hop stands on the line
    var hops = (figure.hops || []).map(function (hop) {
      var a = T(hop[0]), b = T(hop[1]);
      return { a: a, b: b, label: say(hop[2]), rise: Math.min(40, 12 + Math.abs(b - a) * 0.3) };
    });
    // Names that would run into one another stand at different heights, each joined to its dot: 2√2, π and √10
    // within half a unit of each other are three names and not one smear.
    var above = [];
    (figure.points || []).forEach(function (point) {
      var named = Array.isArray(point), at = T(named ? point[0] : point), name = named ? say(point[1]) : "";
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
      if (rises[1] && rises[-1]) { return d.text(name, at, foot - Math.max(rises[1], rises[-1]) - 6 - half); }
      if (rises[1] || rises[-1]) { return d.text(name, at + (rises[1] ? -aside : aside), -11 - half); }
      above.push({ name: name, at: at, half: half, wide: wideOf(name) });
    });
    // Names side by side that overlap are one cluster: its names are set out in a row over the middle of its dots,
    // a little higher, and a thin line leads from each to its dot. A cluster that then reaches its neighbour joins it.
    var clusters = above.slice().sort(function (a, b) { return a.at - b.at; }).map(function (one) { return [one]; }), moved = true;
    function across(group) {
      var wide = group.reduce(function (sum, one) { return sum + one.wide; }, 0) + 8 * (group.length - 1);
      var middle = group.length === 1 ? group[0].at : (group[0].at + group[group.length - 1].at) / 2;
      return [middle - wide / 2, middle + wide / 2];
    }
    while (moved) {
      moved = false;
      for (i = 1; i < clusters.length; i++) {
        if (across(clusters[i])[0] < across(clusters[i - 1])[1] + 6) { clusters.splice(i - 1, 2, clusters[i - 1].concat(clusters[i])); moved = true; break; }
      }
    }
    clusters.forEach(function (group) {
      if (group.length === 1) { return d.text(group[0].name, group[0].at, -11 - group[0].half); }
      var x = across(group)[0], tall = Math.max.apply(null, group.map(function (one) { return one.half; }));
      group.forEach(function (one) {
        var y = -30 - tall;
        d.line("lead", one.at, -7, x + one.wide / 2, y + one.half + 2);
        d.text(one.name, x + one.wide / 2, y);
        x += one.wide + 8;
      });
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
    return d.done("line", figure.line[0] + " – " + figure.line[1] + lineSaid(figure, say));
  }
  // What a number line marks, for its label: each point, by its name where it has one, and each hop.
  function lineSaid(figure, say) {
    var points = (figure.points || []).map(function (point) {
      var named = Array.isArray(point), name = named ? say(point[1]) : "";
      return (name ? name + " " : "") + keptBack(say, String(named ? point[0] : point));
    });
    var hops = (figure.hops || []).map(function (hop) { return hop[0] + " → " + hop[1] + (say(hop[2]) ? " " + say(hop[2]) : ""); });
    return (points.length ? "; " + points.join(", ") : "") + (hops.length ? "; " + hops.join(", ") : "");
  }
  // The same line stood on end: its numbers go up the page, written at its left, and its points, hops and names are at
  // its right.
  function uprightLine(figure, say, d, at) {
    var long = at.long, count = at.count, i;
    function Y(value) { return -at.T(value); }
    var marked = at.labels.concat(at.blanks).map(function (label) { return label.at; });
    d.line("axis", 0, 18, 0, -long - 18);
    d.shape("arrow", [[0, 27], [-5, 17], [5, 17]]);
    d.shape("arrow", [[0, -long - 27], [-5, -long - 17], [5, -long - 17]]);
    for (i = 0; i <= count; i++) {
      var y = -r(i / count * long), major = marked.indexOf(-y) >= 0;
      d.line(major ? "tick major" : "tick", major ? -8 : -5, y, major ? 8 : 5, y);
    }
    at.labels.forEach(function (label) { d.text(label.text, -14, -label.at, true); });
    at.blanks.forEach(function (blank) { at.box(blank, -14 - Math.max(30, plainWide(blank.text) + 12) / 2, -blank.at); });
    (figure.shade || []).forEach(function (part) {
      if (part[0] === "all") {
        d.line("heavy", 0, 18, 0, -long - 18);
        d.shape("arrow heavy-head", [[0, 27], [-5, 17], [5, 17]]);
        d.shape("arrow heavy-head", [[0, -long - 27], [-5, -long - 17], [5, -long - 17]]);
        return;
      }
      // Left is down the line and right is up it: the numbers below and the numbers above.
      var ray = part[1] === "left" || part[1] === "right", a = Y(part[0]), b = ray ? (part[1] === "left" ? 18 : -long - 18) : Y(part[1]);
      d.line("heavy", 0, a, 0, b);
      if (ray) { d.shape("arrow heavy-head", part[1] === "left" ? [[0, 27], [-5, 17], [5, 17]] : [[0, -long - 27], [-5, -long - 17], [5, -long - 17]]); }
      (ray ? [a] : [a, b]).forEach(function (y, n) { d.circle("end" + (part[2 + n] === "open" ? " open" : ""), 0, y, 5.5); });
    });
    var foot = 4, reach = 0;
    (figure.hops || []).forEach(function (hop) {
      var a = Y(hop[0]), b = Y(hop[1]), middle = (a + b) / 2, rise = Math.min(40, 12 + Math.abs(b - a) * 0.3), label = say(hop[2]);
      d.room(foot, a).room(foot + rise, b);
      d.parts.push('<path class="hop" d="M ' + foot + " " + a + " Q " + r(foot + 2 * rise) + " " + r(middle) + " " + foot + " " + b + '"/>');
      var dy = b - middle, dx = -2 * rise, slant = Math.sqrt(dx * dx + dy * dy), ux = dx / slant, uy = dy / slant;
      d.shape("hop-head", [[foot, b], [foot - ux * 9 - uy * 4.5, b - uy * 9 + ux * 4.5], [foot - ux * 9 + uy * 4.5, b - uy * 9 - ux * 4.5]]);
      if (label !== "") { d.text(label, foot + rise + 8 + wideOf(label) / 2, middle); }
      reach = Math.max(reach, rise);
    });
    (figure.points || []).forEach(function (point) {
      var named = Array.isArray(point), y = Y(named ? point[0] : point), name = named ? say(point[1]) : "";
      d.room(-5, y - 5).room(5, y + 5);
      d.parts.push('<circle class="point" cx="0" cy="' + y + '" r="5"/>');
      if (name === "") { return; }
      // A name stands at the right of its dot, beyond a hop that starts or lands there.
      var hopped = (figure.hops || []).some(function (hop) { return Y(hop[0]) === y || Y(hop[1]) === y; });
      d.text(name, 13 + (hopped ? reach + 4 : 0) + wideOf(name) / 2, y);
    });
    return d.done("line", figure.line[0] + " – " + figure.line[1] + lineSaid(figure, say));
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
        var wide = Number(part[0]) * scale, partLabel = say(part[1]), bare = /\b(?:white|blancos?|blancas?)\b/i.test(partLabel);
        d.parts.push('<rect class="part' + (bare ? " bare" : "") + '" x="' + r(x) + '" y="' + r(y) + '" width="' + r(wide) + '" height="' + high + '"/>');
        d.text(partLabel, x + wide / 2, y + high / 2);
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

  // A shaded fraction: {shaded: "3/5", as, across, unequal}, or a list of them, one under the other on wholes of one
  // size. The amount is a fraction, or a decimal or a percent, which are tenths or hundredths: 0.37 and 37% are 37 of
  // 100 squares. as is how the whole is cut: "bar" into strips, "circle" into slices, "grid" into rows and columns
  // (across says how many columns), or a shape with equal sides, cut from its middle to its corners and to the
  // middles of its sides, so a square is cut corner to corner. unequal = true cuts it into parts that are not equal.
  var CUT_SHAPES = { triangle: 3, square: 4, pentagon: 5, hexagon: 6, octagon: 8 };
  var UNEVEN = [1.5, 0.7, 1.15, 0.6, 1.3, 0.8];
  function shadedOf(text) {
    text = String(text).trim();
    var m = /^(\d+)\/(\d+)$/.exec(text), parts;
    if (m) { return { on: Number(m[1]), parts: Number(m[2]) }; }
    if ((m = /^(\d+)%$/.exec(text))) { return { on: Number(m[1]), parts: 100 }; }
    if ((m = /^(\d*)\.(\d{1,2})$/.exec(text))) { parts = m[2].length === 1 ? 10 : 100; return { on: Number(m[1] || 0) * parts + Number(m[2]), parts: parts }; }
    return { on: 0, parts: 1 };
  }
  // Where each of n parts ends, as a share of the whole from 0 to 1: equal, or not.
  function cutsOf(n, unequal) {
    var weights = [], total = 0, at = [0], i;
    for (i = 0; i < n; i++) { weights.push(unequal && n > 1 ? UNEVEN[i % UNEVEN.length] : 1); total += weights[i]; }
    for (i = 0; i < n; i++) { at.push(at[i] + weights[i] / total); }
    at[n] = 1;
    return at;
  }
  function gridAcross(parts, across) {
    if (across && parts % across === 0) { return across; }
    for (var c = Math.ceil(Math.sqrt(parts)); c < parts; c++) { if (parts % c === 0) { return c; } }
    return parts;
  }
  function shaded(figure, rich, say) {
    var list = [].concat(figure.shaded).map(function (text) {
      var v = shadedOf(text);
      v.wholes = Math.max(1, Math.ceil(v.on / v.parts));
      return v;
    });
    var most = Math.max.apply(null, list.map(function (v) { return v.wholes; })), gap = 14, d = new Drawing();
    var as = figure.as || (list.every(function (v) { return v.parts === 100; }) ? "grid" : "bar"), sides = has(CUT_SHAPES, as) ? CUT_SHAPES[as] : 0;
    var room = (440 - gap * (most - 1)) / most, unequal = figure.unequal === true;
    // strips: the bar as a square, cut into upright strips.
    var strips = as === "strips", barred = strips || as === "bar";
    var whole = strips ? Math.min(120, room) : barred ? Math.min(240, room) : as === "grid" ? 0 : 96, high = strips ? whole : barred ? 36 : 96, y = 0;
    function part(css, corners) { d.parts.push('<path class="' + css + '" d="M ' + corners.map(function (c) { return r(c[0]) + " " + r(c[1]); }).join(" L ") + ' Z"/>'); }
    list.forEach(function (v) {
      var cuts = cutsOf(v.parts, unequal), radius = 48, cols = 0, rows = 0, cell = 0;
      if (as === "grid") {
        cols = gridAcross(v.parts, figure.across); rows = v.parts / cols;
        cell = Math.min(44, 132 / Math.max(rows, cols), room / cols);
        whole = cell * cols; high = cell * rows;
      }
      var over = cutsOf(cols, unequal), down = cutsOf(rows, unequal);
      // A shape with equal sides is walked round by its corners and the middles of its sides, 2 for each side.
      var ring = [], turn = sides % 2 ? 0 : Math.PI / sides, n;
      for (n = 0; n < sides; n++) {
        var a = turn + n * 2 * Math.PI / sides, b = turn + (n + 1) * 2 * Math.PI / sides;
        ring.push([radius * Math.sin(a), -radius * Math.cos(a)], [radius * (Math.sin(a) + Math.sin(b)) / 2, -radius * (Math.cos(a) + Math.cos(b)) / 2]);
      }
      function along(t) {
        var i = Math.floor(t + 1e-9), k = t - i, from = ring[i % ring.length], to = ring[(i + 1) % ring.length];
        return [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k];
      }
      for (var w = 0; w < v.wholes; w++) {
        var x = w * (whole + gap);
        for (var p = 0; p < v.parts; p++) {
          var css = "part" + (w * v.parts + p < v.on ? " on" : "");
          if (barred) {
            d.parts.push('<rect class="' + css + '" x="' + r(x + cuts[p] * whole) + '" y="' + y + '" width="' + r((cuts[p + 1] - cuts[p]) * whole) + '" height="' + high + '"/>');
          } else if (as === "grid") {
            // The squares fill a column at a time, so 37 hundredths are 3 columns of ten and 7 more.
            var col = Math.floor(p / rows), row = p % rows;
            d.parts.push('<rect class="' + css + '" x="' + r(x + over[col] * whole) + '" y="' + r(y + down[row] * high) + '" width="' + r((over[col + 1] - over[col]) * whole) +
              '" height="' + r((down[row + 1] - down[row]) * high) + '"/>');
          } else if (sides) {
            var middle = [x + radius, y + radius], from = cuts[p] * ring.length, to = cuts[p + 1] * ring.length, corners = v.parts === 1 ? [] : [middle];
            corners.push(along(from));
            for (n = Math.floor(from + 1e-9) + 1; n < to - 1e-9; n++) { corners.push(ring[n % ring.length]); }
            if (v.parts > 1) { corners.push(along(to)); }
            part(css, corners.map(function (c, k) { return v.parts > 1 && k === 0 ? c : [c[0] + x + radius, c[1] + y + radius]; }));
          } else if (v.parts === 1) {
            d.parts.push('<circle class="' + css + '" cx="' + r(x + radius) + '" cy="' + r(y + radius) + '" r="' + radius + '"/>');
          } else {
            var start = cuts[p] * 2 * Math.PI, end = cuts[p + 1] * 2 * Math.PI;
            d.parts.push('<path class="' + css + '" d="M ' + r(x + radius) + " " + r(y + radius) + " L " + r(x + radius + radius * Math.sin(start)) + " " + r(y + radius - radius * Math.cos(start)) +
              " A " + radius + " " + radius + " 0 " + (end - start > Math.PI ? 1 : 0) + " 1 " + r(x + radius + radius * Math.sin(end)) + " " + r(y + radius - radius * Math.cos(end)) + ' Z"/>');
          }
        }
      }
      d.room(0, y).room(v.wholes * (whole + gap) - gap, y + high);
      y += high + 16;
    });
    return d.done("shaded", [].concat(figure.shaded).map(function (value) { return keptBack(say, value); }).join(", "));
  }
  // A fraction wall: {fraction_wall: [1, 2, 3, 4, 6, 8], shade, labels}. One whole in each row, cut into that many
  // equal parts, every row the same length, so that parts of different sizes can be laid against one another.
  // shade = ["1/6", "3/8"] shades that many parts of that row. Each part has its name in it, 1/6, unless labels =
  // false, and labels = "first" names only the first part of each row.
  function fractionWall(figure, rich, say) {
    var rows = figure.fraction_wall, d = new Drawing(say.marked), wide = 444, named = figure.labels !== false, high = named ? 38 : 26, on = {};
    [].concat(figure.shade || []).forEach(function (text) { var m = /^(\d+)\/(\d+)$/.exec(String(text)); if (m) { on[m[2]] = Number(m[1]); } });
    rows.forEach(function (parts, row) {
      var y = row * high, each = wide / parts;
      for (var p = 0; p < parts; p++) {
        d.rect("part" + (p < (on[parts] || 0) ? " on" : ""), p * each, y, each, high);
        if (named && (figure.labels !== "first" || p === 0)) { d.text(parts === 1 ? "1" : "1/" + parts, p * each + each / 2, y + high / 2 - (parts === 1 ? 0 : 3)); }
      }
    });
    return d.done("fraction_wall", rows.join(", "));
  }
  // An area model: {area_model: [23, 14], products, as}. A box with a column for each part of the first and a row
  // for each part of the second. The kit works out each cell's product: the key shows them, and the worksheet leaves
  // the cells empty to fill in unless products = true. Two fractions are a square cut both ways, one shaded and the
  // other hatched, so that the part with both is their product. as = "lattice" is a lattice of digits.
  function areaModel(figure, rich, say) {
    var model = Diagram.areaModel(figure), d = new Drawing(say.marked), key = say.answer !== undefined, shown = key || figure.products === true, n, i, j;
    function worked(label, x, y) {
      if (!key) { return d.text(label, x, y); }
      var before = d.parts.length;
      d.text(label, x, y);
      for (var k = before; k < d.parts.length; k++) { d.parts[k] = d.parts[k].replace(/^<(text|line) class="/, '<$1 class="checked ').replace(/^<(text|line) x/, '<$1 class="checked" x'); }
    }
    if (model.lattice) {
      var L = model.lattice, cell = 46, W = L.across.length * cell, H = L.down.length * cell;
      for (i = 0; i < L.down.length; i++) {
        for (j = 0; j < L.across.length; j++) {
          d.rect("part", j * cell, i * cell, cell, cell);
          d.line("slant", (j + 1) * cell, i * cell, j * cell, (i + 1) * cell);
          if (shown) { worked(String(L.cells[i][j][0]), j * cell + 14, i * cell + 15); worked(String(L.cells[i][j][1]), j * cell + 33, i * cell + 33); }
        }
      }
      // The slanted lines run on past the left side and the bottom, and a digit of the product stands between each two.
      for (j = 0; j < L.across.length; j++) { d.line("slant", j * cell, H, j * cell - 20, H + 20); }
      for (i = 1; i < L.down.length; i++) { d.line("slant", 0, i * cell, -20, i * cell + 20); }
      L.across.forEach(function (digit, at) { d.text(String(digit), at * cell + cell / 2, -15); });
      L.down.forEach(function (digit, at) { d.text(String(digit), W + 15, at * cell + cell / 2); });
      if (key) {
        L.left.forEach(function (digit, at) { if (digit.trim()) { worked(digit, -14, at * cell + 37); } });
        L.bottom.forEach(function (digit, at) { if (digit.trim()) { worked(digit, at * cell + 9, H + 17); } });
      }
      d.room(-24, -24).room(W + 24, H + 28);
      return d.done("area_model", L.across.join("") + " × " + L.down.join(""));
    }
    if (model.fractions) {
      var f = model.fractions, S = 156, cw = S / f.across[1], rh = S / f.down[1], ax = f.across[0] * cw, by = f.down[0] * rh;
      d.rect("part", 0, 0, S, S);
      if (f.across[0]) { d.rect("part on", 0, 0, ax, S); }
      // The other fraction is hatched, so the two are told apart on a copy without colour.
      for (n = 8; by > 0 && n < S + by; n += 8) {
        var x1 = Math.min(n, S), y1 = n - x1, y2 = Math.min(n, by), x2 = n - y2;
        if (x2 <= S && y1 <= by) { d.line("hatch", x1, y1, x2, y2); }
      }
      for (j = 1; j < f.across[1]; j++) { d.line("am-cut", j * cw, 0, j * cw, S); }
      for (i = 1; i < f.down[1]; i++) { d.line("am-cut", 0, i * rh, S, i * rh); }
      d.rect("am-frame", 0, 0, S, S);
      if (f.across[0]) { d.text(f.across.join("/"), ax / 2, -24); d.line("measure", 0, -6, ax, -6); }
      if (f.down[0]) { d.text(f.down.join("/"), -24, by / 2); d.line("measure", -6, 0, -6, by); }
      if (key && f.across[0] && f.down[0]) { d.rect("am-ring", 0, 0, ax, by); }
      return d.done("area_model", f.across.join("/") + " × " + f.down.join("/"));
    }
    if (!model.cells.length) { d.text("?", 0, 0); return d.done("area_model", "?"); }
    var cells = model.cells.map(function (row) { return row.map(drawn); }), top = model.across.map(drawn), side = model.down.map(drawn);
    var wide = top.map(function (label, col) { return Math.max(56, wideOf(label) + 22, Math.max.apply(null, cells.map(function (row) { return wideOf(row[col]); })) + 22); });
    var tall = side.map(function (label, row) { return Math.max(46, 2 * halfOf(label) + 16, Math.max.apply(null, cells[row].map(function (text) { return 2 * halfOf(text); })) + 16); });
    var lead = Math.max.apply(null, side.map(wideOf)), x = 0, y = 0;
    tall.forEach(function (h, row) {
      x = 0;
      wide.forEach(function (w, col) {
        d.rect("part", x, y, w, h);
        if (shown) { worked(cells[row][col], x + w / 2, y + h / 2); }
        if (row === 0) { d.text(top[col], x + w / 2, -12 - halfOf(top[col])); }
        x += w;
      });
      d.text(side[row], -12 - lead / 2, y + h / 2);
      y += h;
    });
    return d.done("area_model", model.across.join(" + ") + " × " + model.down.join(" + "));
  }

  // A table: {table: [[cell, ...], ...], headers: "left" | "top" | "both"}. Its names are the first cell of each row,
  // the top row, or both. "" leaves a cell empty to fill in. rich typesets a cell's math (the worksheet passes its own).
  function table(figure, rich, say) {
    var top = figure.headers === "top" || figure.headers === "both", left = figure.headers !== "top";
    // A table of many cells is drawn with smaller ones, so a chart of 12 by 12 fits the page.
    var dense = figure.table.length > 8 || figure.table[0].length > 10;
    var rows = figure.table.map(function (row, i) {
      return "<tr>" + row.map(function (cell, j) {
        var tag = (top && i === 0) || (left && j === 0) ? "th" : "td", words = say(cell);
        return "<" + tag + (words === "" ? ' class="blank"' : say.marked[words] ? ' class="checked"' : "") + ">" + rich(words) + "</" + tag + ">";
      }).join("") + "</tr>";
    }).join("");
    return { wide: true, html: '<table class="figure figure-table' + (dense ? " dense" : "") + '">' + rows + "</table>" };
  }

  /* ---------- the pictures of the early years ---------- */

  function sum(numbers) { return numbers.reduce(function (total, n) { return total + n; }, 0); }

  // The things a picture can count with, sort and match. as names one: "circle", "red circle", "big blue fish".
  // Flat shapes and solids first, then small pictures of real things, each drawn from a few shapes of our own.
  // Every one fits a square 22 units across, so a row of ten sits beside the work.
  var COLOURS = { red: "#E5484D", orange: "#F5893A", yellow: "#F7D046", green: "#4CAF6A", blue: "#3F88E0", purple: "#8B62D4",
    pink: "#F48BB8", brown: "#A0714F", gray: "#A3A9AE", black: "#30343A", white: "#FFFFFF" };
  var SIZES = { small: 0.62, big: 1.5 };
  // The texture of each colour whose grey on a copy is close to another's: lines one way or the other, dots, rings, a
  // grid or crossed lines. Yellow, gray, black and white are told apart by how light or dark they are.
  var TEXTURE = { red: '<path d="M0 6 L6 0"/>', blue: '<circle cx="3" cy="3" r="1.1"/>', green: '<path d="M0 3 L6 3"/>',
    orange: '<path d="M3 0 L3 6"/>', purple: '<path d="M0 6 L6 0 M0 0 L6 6"/>', pink: '<circle cx="3" cy="3" r="1.6" class="ring-dot"/>',
    brown: '<path d="M0 3 L6 3 M3 0 L3 6"/>' };
  var IN_COLOUR = false;
  // A book is printed to be coloured in: a thing named with no colour is drawn in outline, as a thing to colour in is.
  // A thing named in a colour keeps it, because its colour tells it apart.
  var LINE_ART = false;
  function textures(colours) {
    return "<defs>" + colours.filter(function (colour) { return has(TEXTURE, colour); }).map(function (colour) {
      return '<pattern id="kit-texture-' + colour + '-N" class="texture" width="6" height="6" patternUnits="userSpaceOnUse">' + TEXTURE[colour] + "</pattern>";
    }).join("") + "</defs>";
  }
  // The same shape again, filled with the texture of its colour. It shows only on a picture that is textured. The
  // fill is set in its style, which no rule of the sheet outranks.
  function textured(colour, element) {
    if (!has(TEXTURE, colour)) { return ""; }
    return element.replace(/^<(\w+) class="[^"]*"( fill="[^"]*")?/, '<$1 class="weave" style="fill: url(#kit-texture-' + colour + '-N)"');
  }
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
    cookie: ["brown", ["l", 0, 0, 10], ["k", -4, -3.6, 1.4], ["k", 3, -5, 1.4], ["k", 4.6, 1.6, 1.4], ["k", -1, 1.4, 1.4], ["k", -4.6, 5, 1.4], ["k", 1.6, 6.4, 1.4]],
    // Two things to measure and to measure with. Each grows longer from its middle, and keeps its ends.
    crayon: ["red", ["m", "M -10.6 -2.8 L 6.4 -2.8 L 6.4 2.8 L -10.6 2.8 Z"], ["l", "M -6.4 -2.8 L 3.6 -2.8 L 3.6 2.8 L -6.4 2.8 Z"],
      ["m", "M 6.4 -2 L 10.6 -0.7 L 10.6 0.7 L 6.4 2 Z"]],
    paperclip: ["gray", ["s", "M 6.4 -1.4 L -6.4 -1.4 C -9.2 -1.4 -9.2 3.4 -6.4 3.4 L 7 3.4 C 11.4 3.4 11.4 -3.6 7 -3.6 L -7 -3.6 C -11.4 -3.6 -11.4 1 -9 2.4"]]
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
  // "green" keeps that colour whatever the thing's colour, and "light green" and "dark green" are shades of it.
  // An optional leading "soft" removes the outline (and hides in outline colouring mode), "thin" draws a finer stroke,
  // and a #RRGGBB hex colour gives a fixed fill without inline styles.
  function paint(word) {
    var tokens = String(word).trim().split(" "), style = "";
    if (tokens.length > 1 && has(PART_STYLE, tokens[0])) { style = " " + PART_STYLE[tokens.shift()]; }
    var rest = tokens.join(" ");
    if (Themes.HEX.test(rest)) { return { cls: "hx" + style, hex: rest }; }
    if (has(PAINT, rest)) { return { cls: PAINT[rest] + style, hex: "" }; }
    var words = rest.split(" "), colour = words.pop(), shade = words.length ? words[0] : "main";
    var base = has(COLOURS, colour) && words.length < 2 && /^(main|light|dark)$/.test(shade) ? PAINT[shade] + " c-" + colour : "m";
    return { cls: base + style, hex: "" };
  }
  // Where a thing grows when a picture asks for it taller or longer: from one y to another (tall), or one x to
  // another (long). All the growing happens there, and what lies beyond keeps its shape: a taller tree has a longer
  // trunk under the same crown. A thing that names no such part is stretched whole.
  var GROWS = { tree: { tall: [3, 10.6] }, house: { tall: [-1, 10.4] }, cylinder: { tall: [-6, 6] }, crayon: { long: [-6, 3.4] }, paperclip: { long: [-5, 5] } };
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
  var STAMP_LIMIT = 490000;   // ~350 KB raw image as base64
  function dataImage(value) { return Themes.dataImage(value, STAMP_LIMIT); }
  function band(given) {
    return Array.isArray(given) && given.length === 2 && isFinite(given[0]) && isFinite(given[1]) && Number(given[0]) < Number(given[1]) ?
      [Number(given[0]), Number(given[1])] : undefined;
  }
  // marks: how the sheet's first language writes numbers, where that is not the kit's way.
  // inColour: the sheet is copied in colour, so its colours need no texture.
  // lineArt: the sheet is a book to colour in, so its things are drawn in outline where no colour is named.
  function own(things, marks, inColour, lineArt) {
    MARKS = marks || null;
    IN_COLOUR = inColour === true;
    LINE_ART = lineArt === true;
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
    // A thing the key colours in, as the answer, is drawn coloured.
    if (LINE_ART && !it.colour && !(how && (how.colour || how.filled))) { how = Object.assign({}, how || {}, { plain: true }); }
    var parts = partsOf(kind), way = ways(kind, how);
    var colour = (how && how.colour) || it.colour || (parts ? parts[0] : "");
    var css = "thing" + (how && how.plain ? " plain" : "") + (colour ? " c-" + colour : "");
    // A thing drawn in a colour the pack names, not one left plain to colour in, counts among the drawing's colours.
    // The colour a thing has of itself, an apple's red, tells nothing apart that its shape does not.
    var given = (how && how.colour) || it.colour, shown = given && has(COLOURS, given) && !(how && how.plain) ? given : "";
    if (shown) { d.colours[shown] = true; }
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
        var one = typeof p[1] === "string" ? '<path class="' + cls + '"' + (hex ? ' fill="' + hex + '"' : "") + ' d="' + pathAt(p[1], px, py) + '"/>' :
          round(cls, p[1], p[2], p[3], p.length === 4 ? p[3] : p[4], hex);
        // The parts in the thing's own colour carry its texture; a part with a colour of its own does not.
        return one + (shown && cls === "m" && !hex ? textured(shown, one) : "");
      }).join("") + "</g>");
    }
    var before = d.parts.length;
    if (kind === "square") { d.rect(css, px(-8), py(-8), px(8) - px(-8), py(8) - py(-8), 2); }
    else if (kind === "rectangle") { d.rect(css, px(-11), py(-7), px(11) - px(-11), py(7) - py(-7), 2); }
    else if (has(CORNERS, kind)) { d.shape(css, CORNERS[kind].map(function (c) { return [px(c[0]), py(c[1])]; })); }
    else {
      var flat = kind === "oval" || kind === "heart" ? FLAT[kind] : FLAT.circle;
      d.room(px(-flat[0]), py(-flat[1])).room(px(flat[0]), py(flat[1]));
      d.parts.push(kind === "heart" ? '<path class="' + css + '" d="' + pathAt(HEART, px, py) + '"/>' : round(css, 0, 0, flat[0], flat[1]));
    }
    if (shown && d.parts.length > before) { d.parts.push(textured(shown, d.parts[d.parts.length - 1])); }
  }

  // Objects to count: {objects: 7, as, row, scatter, crossed}, or a list of groups. One group is drawn in rows of ten
  // (or of row); several groups one under the other, lined up, so equal groups make an array. scatter spreads them
  // about instead, all groups mixed together, in the same places every time. crossed crosses out the last ones drawn.
  // mark and any: the child marks some of them, as on things to pick from, and the key marks the ones the answer names.
  function objects(figure, rich, say) {
    var groups = [].concat(figure.objects), kinds = [].concat(figure.as || "circle"), d = new Drawing(), places = [], i;
    // The biggest thing in the picture sets how far apart they all stand, so big ones never touch.
    var most = Math.max.apply(null, kinds.map(function (kind) { return named(kind).scale; })), pitch = 26 * most;
    // A group of none is an empty plate, and then every group lies on a plate, so that the empty one is seen.
    var plates = groups.some(function (count) { return count === 0; }), down = plates ? pitch + 16 : pitch;
    if (plates) {
      var across = Math.max(3, Math.max.apply(null, groups));
      groups.forEach(function (count, g) { d.rect("plate", -pitch / 2 - 6, g * down - pitch / 2 - 5, across * pitch + 12, pitch + 10, 14); });
    }
    groups.forEach(function (count, g) {
      for (i = 0; i < count; i++) {
        places.push(groups.length > 1 ? [i * pitch, g * down, g] : [i % (figure.row || 10) * pitch, Math.floor(i / (figure.row || 10)) * pitch, g]);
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
  // every `each` of its number (1 when left out) and part of one for what is left over, and under the chart a key
  // that says what one picture stands for.
  function pictograph(figure, rich, say) {
    var d = new Drawing(say.marked), each = figure.each || 1, kind = figure.as || "circle", rows = figure.pictograph;
    var most = Math.max.apply(null, rows.map(function (row) { return Math.ceil(row[1] / each - 1e-9); }));
    var label = chart(d, rows, say, figure.title, Math.max(100, most * 26 - 8), function (number, x, y) {
      var whole = Math.floor(number / each + 1e-9), part = number / each - whole;
      for (var i = 0; i < whole; i++) { thing(d, kind, x + 11 + i * 26, y, 1); }
      // Part of a picture stands for part of what one is worth: a pale outline shows the whole, and its left half,
      // quarter or three quarters is drawn filled over it.
      if (part > 1e-9) {
        var cx = x + 11 + whole * 26, ghostAt = d.parts.length;
        thing(d, kind, cx, y, 1, { plain: true });
        d.parts.push('<g class="portion-ghost">' + d.parts.splice(ghostAt).join("") + "</g>");
        var before = d.parts.length;
        thing(d, kind, cx, y, 1);
        d.parts.push('<svg class="portion" x="' + r(cx - 12) + '" y="' + r(y - 12) + '" width="' + r(24 * part) + '" height="24" viewBox="' +
          r(cx - 12) + " " + r(y - 12) + " " + r(24 * part) + ' 24" overflow="hidden">' + d.parts.splice(before).join("") + "</svg>");
      }
    });
    var under = rows.length * 36 + 20;
    thing(d, kind, 12, under, 1);
    d.text("= " + each, 26 + wideOf("= " + each) / 2, under);
    return d.done("pictograph", label);
  }

  // A clock: {clock: "3:30", as}. A face with its hands at the time; "" leaves the hands off, to draw. A time with
  // a.m. or p.m. has it written under the face, and a time on a 24-hour clock, "15:30", is shown on the face where
  // the hands stand for it. as = "digital" is the time on a display, as it is written.
  var CLOCK_TIME = /^(\d{1,2}):(\d\d)(?:\s*([ap])\.m\.)?$/;
  function clock(figure) {
    var d = new Drawing(), face = 62, time = CLOCK_TIME.exec(String(figure.clock).trim()), i;
    var half = time && time[3] ? (time[3] === "a" ? "a.m." : "p.m.") : "";
    function hand(css, turn, reach) { d.line(css, 0, 0, reach * Math.sin(turn), -reach * Math.cos(turn)); }
    if (figure.as === "digital") {
      var shown = time ? time[1] + ":" + time[2] : ":", wide = Math.max(4, shown.length) * 25 + 30 + (half ? 46 : 0);
      d.rect("lcd", -wide / 2, -32, wide, 64, 9);
      d.numeral(shown, half ? -23 : 0, 0);
      if (half) { d.text(half, wide / 2 - 32, 8); }
      return d.done("clock", time ? figure.clock : "--:--");
    }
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
    if (half) { d.text(half, 0, face + 16); }
    return d.done("clock", time ? figure.clock : "--:--");
  }

  // Money: {money: ["quarter", "dime", 5, 1], values, currency}. A name is a coin and a number is a bill of that
  // many dollars. A coin is drawn in proportion to the real one, in its metal, with its value on it: values = false
  // leaves the value off, so that the coin is told by its size, its colour and its edge. currency = "euro" or
  // "pound" takes that money's coins, "20c" or "50p", and its notes. A bill is not to the coins' scale.
  // A coin: [what is written on it, millimetres across, its metal, its edge or shape].
  var COINS = {
    dollar: { penny: ["1¢", 19.05, "copper"], nickel: ["5¢", 21.21, "silver"], dime: ["10¢", 17.91, "silver", "reeded"],
      quarter: ["25¢", 24.26, "silver", "reeded"], "half dollar": ["50¢", 30.61, "silver", "reeded"], "dollar coin": ["$1", 26.49, "gold"] },
    euro: { "1c": ["1c", 16.25, "copper"], "2c": ["2c", 18.75, "copper"], "5c": ["5c", 21.25, "copper"], "10c": ["10c", 19.75, "gold", "reeded"],
      "20c": ["20c", 22.25, "gold"], "50c": ["50c", 24.25, "gold", "reeded"], "€1": ["€1", 23.25, "silver", "ring gold"], "€2": ["€2", 25.75, "gold", "ring silver"] },
    pound: { "1p": ["1p", 20.3, "copper"], "2p": ["2p", 25.9, "copper"], "5p": ["5p", 18, "silver", "reeded"], "10p": ["10p", 24.5, "silver", "reeded"],
      "20p": ["20p", 21.4, "silver", "sides 7"], "50p": ["50p", 27.3, "silver", "sides 7"], "£1": ["£1", 23.43, "silver", "ring gold sides 12"], "£2": ["£2", 28.4, "silver", "ring gold"] }
  };
  var MONEY_SIGN = { dollar: "$", euro: "€", pound: "£" };
  function money(figure) {
    var d = new Drawing(), x = 0, y = 0, labels = [], coins = COINS[has(COINS, figure.currency) ? figure.currency : "dollar"];
    var sign = MONEY_SIGN[has(COINS, figure.currency) ? figure.currency : "dollar"], valued = figure.values !== false;
    figure.money.forEach(function (item) {
      var coin = has(coins, item) ? coins[item] : null, wide = coin ? coin[1] * 1.8 : 92, label = coin ? coin[0] : sign + item;
      if (x && x + wide > 440) { x = 0; y += 62; }
      if (coin) {
        var cx = x + wide / 2, radius = wide / 2, edge = coin[3] || "", sides = /sides (\d+)/.exec(edge), ring = /ring (\w+)/.exec(edge);
        var css = "coin " + (ring ? ring[1] : coin[2]);
        if (sides) {
          // A coin with flat sides: seven on a 20p and a 50p, twelve on a pound.
          var corners = [], count = Number(sides[1]);
          for (var n = 0; n < count; n++) { corners.push([cx + radius * Math.sin(2 * Math.PI * n / count), y - radius * Math.cos(2 * Math.PI * n / count)]); }
          d.shape(css, corners);
        } else { d.circle(css, cx, y, radius); }
        // A coin of two metals has its middle in the other one. A milled edge is a ring of short lines inside the rim.
        if (ring) { d.circle("coin " + coin[2], cx, y, radius * 0.68); }
        if (/reeded/.test(edge)) { d.circle("reeded", cx, y, radius - 2.6); }
        if (valued) { d.small(label, cx, y); }
      } else {
        d.rect("bill", x, y - 20, wide, 40, 3);
        d.rect("bill-edge", x + 5, y - 15, wide - 10, 30, 2);
        d.text(label, x + wide / 2, y);
      }
      // A coin with no value on it is not told by its value to a screen reader either: it is named.
      labels.push(coin && !valued ? String(item) : label);
      x += wide + 8;
    });
    return d.done("money", labels.join(", "));
  }

  // A thing by name drawn from one place to another along a line, its foot on y: a crayon 5 units long. It is
  // drawn at its own height and stretched to the length, and one that says where it grows keeps its ends.
  function laid(d, as, x1, x2, y, high) {
    var kind = named(as).kind, reach = reachFor(kind), wide = reach[0][1] - reach[0][0], tall = reach[1][1] - reach[1][0];
    // A thing that is long and thin by nature, a crayon, stays thin. Another is as tall as a long one of it needs.
    high = high || (wide > 2.5 * tall ? 15 : Math.max(24, Math.min(38, (x2 - x1) / 5)));
    var size = Math.min(high / tall, (x2 - x1) / wide), long = (x2 - x1) / (wide * size);
    var how = { long: long }, way = ways(kind, how);
    // Where the thing's own left edge and foot come to, so that it starts at x1 and stands on y.
    var x = x1 - size * way[0](reach[0][0]), top = y - size * tall;
    thing(d, as, x, top - size * reach[1][0], size, how);
    return size * tall;
  }
  // A ruler: {ruler: 6, unit, marks, measure, as, life_size}. Numbered from 0 to its length, with its 0 in from the
  // end, as on a real one. marks cuts each unit into halves, quarters, eighths, sixteenths or tenths. measure lays up
  // to two things along its top edge, each [from, to]: bars, or with as the things named, a crayon or a leaf.
  // life_size = "in" or "cm" prints the ruler at its true size, an inch to the inch, whatever the sheet. Without
  // it the ruler is a picture and an inch on it is not an inch on the paper.
  var LIFE = { "in": 1 / INCH, cm: 1 / INCH / 2.54 };
  function ruler(figure, rich, say) {
    var length = figure.ruler, cuts = figure.marks ? Number(figure.marks.split("/")[1]) : 1;
    // A long ruler is as long as its numbers need, up to the width of the page.
    var life = has(LIFE, figure.life_size) ? LIFE[figure.life_size] : 0, long = life ? length * life : Math.min(length * 44, Math.max(460, Math.min(540, length * 18)));
    var d = new Drawing(say.marked), unit = say(figure.unit === undefined && life ? figure.life_size : figure.unit), i;
    var bars = !figure.measure ? [] : Array.isArray(figure.measure[0]) ? figure.measure : [figure.measure];
    var things = figure.as === undefined ? [] : [].concat(figure.as);
    function X(value) { return number(value) / length * long; }
    var foot = -3;
    bars.forEach(function (bar, n) {
      var as = things.length ? things[Math.min(n, things.length - 1)] : null;
      if (as) { foot -= laid(d, as, X(bar[0]), X(bar[1]), foot) + 6; } else { d.rect("measure", X(bar[0]), foot - 14, X(bar[1]) - X(bar[0]), 14); foot -= 19; }
    });
    d.rect("ruler", -16, 0, long + 32, unit ? 50 : 36, 3);
    var pitch = long / (length * cuts);
    for (i = 0; i <= length * cuts; i++) {
      var x = i / (length * cuts) * long, whole = i % cuts === 0;
      d.line(whole ? "tick major" : pitch < 3 ? "tick fine" : "tick", x, 0, x, whole ? 13 : i * 2 % cuts === 0 ? 9.5 : i * 4 % cuts === 0 ? 7.5 : i * 8 % cuts === 0 ? 5.5 : 4);
    }
    // Every number where there is room for it, and every second or fifth one on a long ruler.
    var skip = long / length >= 15 ? 1 : long / length >= 8 ? 2 : 5;
    for (i = 0; i <= length; i += skip) { d.small(String(i), i / length * long, 23); }
    if (unit) { d.small(unit, -8 + plainWide(unit) * 6 / 14, 39); }
    return d.done("ruler" + (life ? " life" : ""), ["0 – " + length + (unit ? " " + unit : "")].concat(bars.map(function (bar) { return bar[0] + " – " + bar[1]; })).join("; "));
  }
  // Units laid end to end: {span: 5, of, with}. A thing so many units long, and under it that many of the unit,
  // touching, from one end of it to the other. The one number draws both, so the count is the length.
  function span(figure) {
    var d = new Drawing(), count = figure.span, unit = figure["with"] || "cube", scale = 1.3;
    var reach = reachFor(named(unit).kind), wide = (reach[0][1] - reach[0][0]) * scale, tall = (reach[1][1] - reach[1][0]) * scale;
    if (figure.of) { laid(d, figure.of, 0, count * wide, -6); } else { d.rect("measure", 0, -24, count * wide, 16); }
    for (var n = 0; n < count; n++) { laid(d, unit, n * wide, (n + 1) * wide, tall, tall); }
    return d.done("span", String(count));
  }

  /* ---------- things a young child counts on: dice, dominoes, fingers, beads, cubes, and numerals to trace ---------- */

  // Where the dots of a die or a domino stand, on a grid of three by three: 0 to 9 dots.
  function pipsOf(count) {
    var corners = [[-1, -1], [1, 1], [1, -1], [-1, 1]], middle = [[0, 0]], sides = [[-1, 0], [1, 0]], ends = [[0, -1], [0, 1]];
    return [[], middle, corners.slice(0, 2), corners.slice(0, 2).concat(middle), corners, corners.concat(middle), corners.concat(sides),
      corners.concat(sides, middle), corners.concat(sides, ends), corners.concat(sides, ends, middle)][count] || [];
  }
  function pips(d, count, x, y, pitch) {
    pipsOf(count).forEach(function (at) { d.circle("pip", x + at[0] * pitch, y + at[1] * pitch, pitch * 0.36); });
  }
  // Dice: {dice: 5} or {dice: [3, 4]}. The face of each die, with its dots.
  function dice(figure) {
    var d = new Drawing(), faces = [].concat(figure.dice), size = 50;
    faces.forEach(function (count, n) {
      d.rect("die", n * (size + 14), 0, size, size, 9);
      pips(d, count, n * (size + 14) + size / 2, size / 2, 13);
    });
    return d.done("dice", faces.join(", "));
  }
  // Dominoes: {domino: [3, 5]} or a list of them. Two squares side by side, each with 0 to 9 dots.
  function domino(figure) {
    var d = new Drawing(), tiles = Array.isArray(figure.domino[0]) ? figure.domino : [figure.domino], size = 46;
    tiles.forEach(function (halves, n) {
      var x = n * (2 * size + 18);
      d.rect("die", x, 0, 2 * size, size, 7);
      d.line("rule", x + size, 5, x + size, size - 5);
      pips(d, halves[0], x + size / 2, size / 2, 12);
      pips(d, halves[1], x + size * 1.5, size / 2, 12);
    });
    return d.done("domino", tiles.map(function (halves) { return halves.join(" | "); }).join(", "));
  }
  // Fingers: {fingers: 7, hands}. Hands with that many fingers held up, the first five on one hand. One hand
  // shows up to five unless hands = 2.
  function fingers(figure) {
    var d = new Drawing(), count = figure.fingers, hands = figure.hands || (count > 5 ? 2 : 1);
    for (var h = 0; h < hands; h++) {
      var up = Math.max(0, Math.min(5, count - h * 5)), flip = h ? -1 : 1, cx = h * 104;
      // Four fingers along the top, the first finger nearest the thumb, and the thumb at the side. A finger that is
      // down is a stub.
      [[13.5, 36], [4.5, 40], [-4.5, 37], [-13.5, 30]].forEach(function (finger, n) {
        var long = n < up ? finger[1] : 9;
        d.rect("hand-skin", cx + flip * finger[0] - 4.3, -long, 8.6, long + 8, 4.3);
      });
      var out = up === 5 ? 21 : 7, tip = [cx + flip * (20 + out), 14 - out * 0.45];
      // The thumb is a thick line with its edge drawn under it.
      ["thumb-edge", "thumb"].forEach(function (css) { d.parts.push('<path class="' + css + '" d="M ' + r(cx + flip * 17) + " 24 L " + r(tip[0]) + " " + r(tip[1]) + '"/>'); });
      d.room(Math.min(cx + flip * 17, tip[0]) - 5, tip[1] - 5).room(Math.max(cx + flip * 17, tip[0]) + 5, 30);
      d.rect("hand-skin", cx - 20, 0, 40, 42, 10);
    }
    return d.done("fingers", String(count));
  }
  // A string of beads: {beads: 12} or {beads: [7, 5]}. The beads change colour every five, as on a real string, and
  // a list leaves a gap between its groups.
  function beads(figure) {
    var d = new Drawing(), groups = [].concat(figure.beads), x = 14, n = 0, total = sum(groups);
    d.line("cord", 0, 0, total * 19 + (groups.length - 1) * 26 + 28, 0);
    groups.forEach(function (count) {
      for (var i = 0; i < count; i++, n++) { d.circle("bead" + (Math.floor(n / 5) % 2 ? " other" : ""), x + 9.5, 0, 9); x += 19; }
      x += 26;
    });
    return d.done("beads", groups.join(", "));
  }
  // A train of cubes that snap together: {cube_train: 7} or {cube_train: [4, 3]}, each group in a colour of its own.
  // upright = true stands it on end, as a tower.
  function cubeTrain(figure) {
    var d = new Drawing(), groups = [].concat(figure.cube_train), size = 26, n = 0, up = figure.upright === true;
    groups.forEach(function (count, g) {
      for (var i = 0; i < count; i++, n++) {
        var x = up ? 0 : n * size, y = up ? -n * size : 0;
        // The stud that the next cube snaps onto.
        if (up) { d.rect("link c" + g % 4, x + size / 2 - 5, y - 4, 10, 5); } else { d.rect("link c" + g % 4, x + size - 1, y + size / 2 - 5, 5, 10); }
        d.rect("link c" + g % 4, x, y, size, size, 2);
      }
    });
    return d.done("cube_train", groups.join(", "));
  }
  // A numeral to trace: {trace: 3, times}. Each digit is one dotted line to go over with a pencil, with a dot where
  // the pencil starts, standing on a line to write on. times repeats it along the line. Any other character is its
  // outline in dots.
  var STROKES = {
    "0": "M 10 0 C 2 0 0 8 0 16 C 0 24 2 32 10 32 C 18 32 20 24 20 16 C 20 8 18 0 10 0",
    "1": "M 4 7 L 11 0 L 11 32",
    "2": "M 1 8 C 1 2 5 0 10 0 C 16 0 19 3 19 8 C 19 14 12 19 1 32 L 20 32",
    "3": "M 2 5 C 4 1 7 0 10 0 C 15 0 18 3 18 8 C 18 12 15 15 9 15 C 16 15 19 19 19 23 C 19 29 15 32 10 32 C 6 32 3 30 1 26",
    "4": "M 15 0 L 0 22 L 20 22 M 15 0 L 15 32",
    "5": "M 18 0 L 4 0 L 2 14 C 5 11 8 11 10 11 C 16 11 19 15 19 21 C 19 28 15 32 10 32 C 6 32 3 30 1 26",
    "6": "M 17 3 C 15 1 13 0 10 0 C 3 0 1 9 1 18 C 1 27 4 32 10 32 C 16 32 19 28 19 22 C 19 16 16 13 10 13 C 5 13 2 16 1 20",
    "7": "M 1 0 L 20 0 L 8 32",
    "8": "M 10 0 C 5 0 2 3 2 8 C 2 11 4 15 10 15 C 17 15 19 20 19 24 C 19 29 15 32 10 32 C 5 32 1 29 1 24 C 1 20 3 15 10 15 C 16 15 18 11 18 8 C 18 3 15 0 10 0",
    "9": "M 19 10 C 19 16 15 19 10 19 C 4 19 1 15 1 10 C 1 4 5 0 10 0 C 15 0 19 4 19 10 L 19 20 C 19 28 15 32 9 32 C 6 32 4 31 2 29"
  };
  function trace(figure) {
    var d = new Drawing(), text = String(figure.trace), times = figure.times || 1, size = 1.7, x = 0;
    for (var t = 0; t < times; t++) {
      text.split("").forEach(function (letter) {
        if (has(STROKES, letter)) {
          var first = /^M (-?[\d.]+) (-?[\d.]+)/.exec(STROKES[letter]);
          d.parts.push('<path class="trace" transform="translate(' + r(x) + " " + r(-32 * size) + ") scale(" + size + ')" d="' + STROKES[letter] + '"/>');
          d.circle("pin", x + Number(first[1]) * size, (Number(first[2]) - 32) * size, 2.6);
          x += 20 * size + 12;
        } else {
          d.parts.push('<text class="trace-text" x="' + r(x + 20) + '" y="0">' + esc(letter) + "</text>");
          // A letter's room is the height of its line in the font, which reaches a fifth of its size below the line.
          d.room(x + 20 - 34, -64).room(x + 20 + 34, 18);
          x += 52;
        }
      });
      x += 18;
    }
    d.room(-6, -32 * size - 6).room(x - 24, 8);
    d.line("rule", -6, 5, x - 24, 5);
    return d.done("trace", text);
  }
  // A pattern that grows: {growing: [[1], [1, 3, 1], [1, 1, 5, 1, 1]], align, labels}. Each figure is its columns
  // of square tiles, how many in each, standing on one line, or each column about its middle with align =
  // "middle". The numbers draw the tiles, so how many tiles a figure has is the sum of its numbers. "?" leaves
  // room for the next figure. Under each is its number, unless labels = false.
  function growing(figure, rich, say) {
    var d = new Drawing(say.marked), tile = 20, x = 0, middle = figure.align === "middle";
    var tallest = Math.max.apply(null, [1].concat([].concat.apply([], figure.growing.filter(Array.isArray))));
    figure.growing.forEach(function (columns, n) {
      var wide = Array.isArray(columns) ? columns.length * tile : Math.max(3, tallest) * tile;
      if (Array.isArray(columns)) {
        columns.forEach(function (count, col) {
          for (var k = 0; k < count; k++) {
            d.rect("tile", x + col * tile, middle ? (tallest - count) / 2 * tile + k * tile : (tallest - 1 - k) * tile, tile, tile);
          }
        });
      } else { d.rect("blank", x, 0, wide, tallest * tile, 7); }
      if (figure.labels !== false) { d.text(String(n + 1), x + wide / 2, tallest * tile + 18); }
      d.room(x, 0).room(x + wide, tallest * tile);
      x += wide + 34;
    });
    return d.done("growing", figure.growing.map(function (columns) { return Array.isArray(columns) ? String(sum(columns)) : "?"; }).join(", "));
  }

  /* ---------- tools that are read: a thermometer, a measuring jug, a dial, a balance, a calendar ---------- */

  // The scale of a tool that is read: {scale: [low, high], step, marks, unit}. A number stands at every step, and
  // marks cuts each step into that many parts with smaller marks. With no step, it is the smallest ordinary one
  // that gives at most ten numbers.
  var STEPS = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000];
  function gauge(figure, say) {
    var low = exact(figure.scale[0]), high = exact(figure.scale[1]), range = high.sub(low);
    var step = figure.step !== undefined ? exact(figure.step) : exact(STEPS.filter(function (one) {
      var count = range.toNumber() / one;
      return count <= 10 && Math.abs(count - Math.round(count)) < 1e-9;
    })[0] || range.toNumber());
    var count = Math.max(1, Math.round(range.div(step).toNumber())), marks = figure.marks || 1, unit = say(figure.unit);
    var decimal = /\./.test([figure.step, figure.scale[0], figure.scale[1]].join(" ")), labels = [], i;
    for (i = 0; i <= count; i++) {
      var value = low.add(step.mul(i)), below = value.toNumber() < 0, size = below ? value.mul(-1) : value;
      labels.push((below ? "-" : "") + Core.show(size, decimal ? "decimal" : "mixed"));
    }
    return { low: low.toNumber(), high: high.toNumber(), count: count, marks: marks, unit: unit, labels: labels,
      // How far along the scale a reading is, from 0 to 1. A tool with no reading yet has none.
      at: function (reading) {
        if (reading === "" || reading === undefined || reading === null) { return null; }
        var found;
        try { found = number(reading); } catch (error) { return null; }
        return isFinite(found) ? Math.max(0, Math.min(1, (found - low.toNumber()) / range.toNumber())) : null;
      } };
  }
  // A thermometer: {thermometer: 23, scale: [-10, 40], step, marks, unit}. The liquid stands at the reading, and ""
  // leaves the tube empty to colour in.
  function thermometer(figure, rich, say) {
    var g = gauge(figure, say), d = new Drawing(say.marked), long = Math.max(170, Math.min(300, g.count * g.marks * 7, g.count * 44)), at = g.at(figure.thermometer), i;
    d.parts.push('<path class="tube" d="M -7 ' + r(-long - 14) + " A 7 7 0 0 1 7 " + r(-long - 14) + ' L 7 17 A 16 16 0 1 1 -7 17 Z"/>');
    d.room(-16, -long - 21).room(16, 46);
    d.circle("mercury", 0, 30, 11.5);
    d.rect("mercury", -3.2, at === null ? 14 : -at * long, 6.4, (at === null ? 6 : at * long + 20));
    for (i = 0; i <= g.count * g.marks; i++) {
      var y = -i / (g.count * g.marks) * long, major = i % g.marks === 0;
      d.line(major ? "tick major" : "tick", 7, y, major ? 19 : (g.marks % 2 === 0 && i % (g.marks / 2) === 0 ? 15 : 12), y);
      if (major) { d.text(g.labels[i / g.marks], 24 + wideOf(g.labels[i / g.marks]) / 2, y); }
    }
    if (g.unit) { d.text(g.unit, 0, -long - 34); }
    return d.done("thermometer", figure.thermometer === "" ? "?" : keptBack(say, String(figure.thermometer)) + (g.unit ? " " + g.unit : ""));
  }
  // A measuring jug: {beaker: 350, scale: [0, 500], step, marks, unit}. The liquid stands at the reading, and ""
  // is an empty jug to colour in.
  function beaker(figure, rich, say) {
    var g = gauge(figure, say), d = new Drawing(say.marked), long = Math.max(150, Math.min(260, g.count * g.marks * 7, g.count * 40)), wide = 116, at = g.at(figure.beaker), i;
    if (at !== null && at > 0) { d.parts.push('<path class="liquid" d="M 0 ' + r(-at * long) + " L " + wide + " " + r(-at * long) + " L " + wide + " 0 Q " + wide + " 8 " + (wide - 8) + ' 8 L 8 8 Q 0 8 0 0 Z"/>'); }
    d.parts.push('<path class="glass" d="M -9 ' + r(-long - 26) + " L 0 " + r(-long - 20) + " L 0 0 Q 0 8 8 8 L " + (wide - 8) + " 8 Q " + wide + " 8 " + wide + " 0 L " + wide + " " + r(-long - 26) + '"/>');
    d.room(-9, -long - 26).room(wide, 8);
    for (i = 0; i <= g.count * g.marks; i++) {
      var y = -i / (g.count * g.marks) * long, major = i % g.marks === 0;
      if (i || g.low !== 0) { d.line(major ? "tick major" : "tick", 0, y, major ? 22 : (g.marks % 2 === 0 && i % (g.marks / 2) === 0 ? 16 : 11), y); }
      if (major && (i || g.low !== 0)) { d.text(g.labels[i / g.marks], -8, y, true); }
    }
    if (g.unit) { d.text(g.unit, wide / 2, -long - 38); }
    return d.done("beaker", figure.beaker === "" ? "?" : keptBack(say, String(figure.beaker)) + (g.unit ? " " + g.unit : ""));
  }
  // A dial: {dial: 3.5, scale: [0, 10], step, marks, unit, as}. Its scale runs three quarters of the way round and
  // its needle points at the reading. "" leaves the needle off, to draw. as = "scale" is a weighing scale: the
  // dial with a pan on top.
  function dial(figure, rich, say) {
    var g = gauge(figure, say), d = new Drawing(say.marked), radius = 82, at = g.at(figure.dial), i;
    function turn(share) { return (-135 + 270 * share) * Math.PI / 180; }
    function point(share, reach) { return [reach * Math.sin(turn(share)), -reach * Math.cos(turn(share))]; }
    if (figure.as === "scale") {
      d.rect("pan", -70, -radius - 22, 140, 8, 3);
      d.rect("pan", -9, -radius - 14, 18, 16);
      d.rect("pan", -58, radius - 6, 116, 16, 4);
    }
    d.circle("face", 0, 0, radius);
    for (i = 0; i <= g.count * g.marks; i++) {
      var share = i / (g.count * g.marks), major = i % g.marks === 0, a = point(share, radius - 3), b = point(share, radius - (major ? 15 : 9));
      d.line(major ? "tick major" : "tick", a[0], a[1], b[0], b[1]);
      if (major) { var p = point(share, radius - 28); d.small(g.labels[i / g.marks], p[0], p[1]); }
    }
    if (g.unit) { d.text(g.unit, 0, radius * 0.52); }
    if (at !== null) { var tip = point(at, radius - 20), tail = point(at, -14); d.line("hand minute", tail[0], tail[1], tip[0], tip[1]); }
    d.circle("pin", 0, 0, 4.5);
    return d.done("dial", figure.dial === "" ? "?" : keptBack(say, String(figure.dial)) + (g.unit ? " " + g.unit : ""));
  }
  // A balance: {balance: [left, right], tilt}. Each side is what lies in its pan: things by name, and anything else
  // is a weight with that written on it, "x" or "5 kg". tilt is the side that goes down, "left" or "right", and
  // left out the two pans are level.
  function balance(figure, rich, say) {
    var d = new Drawing(say.marked), down = figure.tilt === "left" ? -1 : figure.tilt === "right" ? 1 : 0, arm = 118, drop = down * 20;
    d.shape("pan", [[0, 0], [-16, 78], [16, 78]]);
    d.rect("pan", -44, 78, 88, 8, 3);
    d.line("beam", -arm, -drop, arm, drop);
    d.circle("pin", 0, 0, 4.5);
    figure.balance.forEach(function (side, n) {
      var x = n ? arm : -arm, top = n ? drop : -drop, pan = top + 62, items = side || [];
      d.line("cord", x, top, x - 40, pan);
      d.line("cord", x, top, x + 40, pan);
      d.parts.push('<path class="pan" d="M ' + (x - 50) + " " + pan + " L " + (x + 50) + " " + pan + " Q " + (x + 44) + " " + (pan + 16) + " " + x + " " + (pan + 16) + " Q " + (x - 44) + " " + (pan + 16) + " " + (x - 50) + " " + pan + ' Z"/>');
      d.room(x - 50, top).room(x + 50, pan + 16);
      // What lies in the pan: up to three in a row, a second row standing on the first.
      items.forEach(function (item, k) {
        var row = Math.floor(k / 3), inRow = Math.min(3, items.length - row * 3), cx = x + (k % 3 - (inRow - 1) / 2) * 27, cy = pan - 13 - row * 25;
        var name = String(item).split(" ").pop();
        if (THINGS.indexOf(name) >= 0 || has(mine, name)) { thing(d, String(item), cx, cy, 1.1); }
        else { d.shape("weight", [[cx - 12, cy + 12], [cx - 8, cy - 9], [cx + 8, cy - 9], [cx + 12, cy + 12]]); d.small(say(item), cx, cy + 2); }
      });
    });
    return d.done("balance", figure.balance.map(function (side) { return (side || []).map(function (item) { return say(item); }).join(" + ") || "0"; }).join(down < 0 ? " > " : down > 0 ? " < " : " = "));
  }
  // A calendar: {calendar: "2027-03", marked, start, title}, the month of a year, set out from the day of the week
  // its first day falls on, which the kit works out. Or {calendar: [31, "tuesday"]}: a month of so many days whose
  // first is that day. marked rings days, and start = "monday" begins each week on Monday.
  var WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
  var WEEK_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  var MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  function calendarOf(figure) {
    var given = figure.calendar, found = /^(\d{4})-(\d{1,2})$/.exec(String(given));
    if (found) {
      var year = Number(found[1]), month = Number(found[2]);
      return { days: new Date(Date.UTC(year, month, 0)).getUTCDate(), first: new Date(Date.UTC(year, month - 1, 1)).getUTCDay(), year: year, month: month };
    }
    return { days: Number(given[0]), first: Math.max(0, WEEKDAYS.indexOf(String(given[1]).toLowerCase())), year: 0, month: 0 };
  }
  function calendar(figure, rich, say) {
    var c = calendarOf(figure), d = new Drawing(say.marked), cell = 50, high = 36, from = figure.start === "monday" ? 1 : 0, marked = [].concat(figure.marked || []);
    var language = (say.languages || ["en"])[0], names = WEEK_SHORT.slice(), heading = c.month ? MONTH_NAMES[c.month - 1] + " " + c.year : "", i;
    // The sheet's own language names the days and the month, where the reader's machine knows it.
    try {
      var short = new Intl.DateTimeFormat(language, { weekday: "short", timeZone: "UTC" }), month = new Intl.DateTimeFormat(language, { month: "long", year: "numeric", timeZone: "UTC" });
      names = names.map(function (name, day) { return short.format(new Date(Date.UTC(2023, 0, 1 + day))); });
      if (c.month) { heading = month.format(new Date(Date.UTC(c.year, c.month - 1, 1))); heading = heading.charAt(0).toUpperCase() + heading.slice(1); }
    } catch (error) { /* English names */ }
    if (figure.title !== undefined) { heading = say(figure.title); }
    var lead = (c.first - from + 7) % 7, weeks = Math.ceil((lead + c.days) / 7);
    if (heading) { d.text(heading, 3.5 * cell, -high - 16); }
    for (i = 0; i < 7; i++) {
      d.rect("head", i * cell, -high + 8, cell, high - 8);
      d.small(names[(i + from) % 7], i * cell + cell / 2, -high / 2 + 5);
    }
    for (i = 0; i < weeks * 7; i++) {
      var x = (i % 7) * cell, y = Math.floor(i / 7) * high, day = i - lead + 1;
      d.rect("part", x, y, cell, high);
      if (day >= 1 && day <= c.days) {
        if (marked.indexOf(day) >= 0) { d.circle("day-ring", x + cell / 2, y + high / 2, 14); }
        d.text(String(day), x + cell / 2, y + high / 2);
      }
    }
    return d.done("calendar", heading || c.days + " days");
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
  function path(figure, rich, say) {
    var d = new Drawing(), missing = figure.missing || [], from = figure.from === undefined ? 1 : figure.from, step = figure.step === undefined ? 1 : figure.step;
    var numbers = [], key = say && say.answer !== undefined, n;
    for (n = 0; n < figure.path; n++) { numbers.push(from + n * step); }
    var square = Math.max(34, Math.max.apply(null, numbers.map(function (value) { return plainWide(String(value)); })) + 14);
    numbers.forEach(function (value, at) {
      var x = at % 10 * square, y = Math.floor(at / 10) * 44, left = missing.indexOf(value) >= 0;
      d.rect("step", x, y, square, 34);
      // The kit counts the path, so on a key it writes the numbers that were left out.
      d.marked = {};
      if (left && key) { d.marked[String(value)] = true; }
      if (!left || key) { d.text(String(value), x + square / 2, y + 17); }
    });
    return d.done("path", numbers.length > 40 ? numbers[0] + " – " + numbers[numbers.length - 1] :
      numbers.map(function (value) { return missing.indexOf(value) >= 0 && !key ? "?" : String(value); }).join(", "));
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
    if (what && what.label !== undefined && !kindOf(what)) {
      var words = say(what.label);
      return { wide: Math.max(34, wideOf(words) + 10), tall: 34, draw: function (d, x, y) { d.text(words, x, y); } };
    }
    // A box among the things to pick from is drawn as the picture of a box always is here.
    var inner = what && Array.isArray(what.box) ? cuboid(what, rich, say) : DRAW[kindOf(what)](what, rich, say);
    // A graph, a chart or a diagram among the things to pick from is drawn small enough for two to stand side by side.
    var small = SMALL_AS_DRAWN.indexOf(kindOf(what)) >= 0 ? 1 : Math.min(1, 254 / inner.box[2], 236 / inner.box[3]);
    return { wide: inner.box[2] * small, tall: inner.box[3] * small, draw: function (d, x, y) { d.inset(inner, x, y, small); } };
  }
  // The small pictures that have always stood inside another at their own size. Every other kind is fitted.
  var SMALL_AS_DRAWN = ["objects", "ten_frame", "five_frame", "card", "blocks", "tally", "clock", "money", "shaded", "shape", "scene"];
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
        how.filled = colours(of[i]);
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
    if (figure.as === "text") { return matchText(figure, rich, say); }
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
  // "heart, star" for two boxes. A pattern that asks for its unit or its mistake (ask = "unit" or "mistake") shows
  // every thing, and the key rings the checked answer: the things of the unit, or the place of the mistake.
  function pattern(figure, rich, say) {
    var d = new Drawing(), names = figure.pattern, asked = say.answer === undefined ? "" : figure.ask || "";
    var filled = say.answer === undefined || asked ? [] : String(say.answer).split(",");
    // A pattern of numbers is written in numerals: 2, 4, 6 and a box for the next.
    var numerals = names.some(function (name) { return typeof name === "number"; });
    var most = numerals ? 1 : Math.max.apply(null, names.concat(filled).map(function (name) { return name === "?" ? 1 : named(name.trim()).scale; }));
    var digits = Math.max.apply(null, names.concat(filled).map(function (name) { return String(name).trim().length; }));
    var pitch = numerals ? Math.max(58, digits * 25 + 24) : 58 * most, size = numerals ? pitch - 10 : 48 * most, blanks = 0;
    names.forEach(function (name, i) {
      var x = i * pitch, given = name === "?" ? (filled[blanks++] || "").trim() : name;
      if (name === "?") { d.rect("blank" + (given ? " checked" : ""), x - size / 2, numerals ? -24 : -size / 2, size, numerals ? 48 : size, 7); }
      if (numerals) { if (given !== "") { d.numeral(String(given), x, 0); } return; }
      if (given) { thing(d, given, x, 0, 2.2 * named(given).scale * (name === "?" ? 0.84 : 1)); }
    });
    // ring = "unit" rings the part that repeats, the first time it shows, and ring = "mistake" the thing that breaks
    // the pattern: both found by the kit from the things themselves.
    var marks = figure.ring ? Core.diagram.patternMarks(figure) : { period: null, mistake: null }, high = numerals ? 24 : size / 2;
    if (asked === "unit") { marks.period = String(say.answer).split(",").length; }
    if (asked === "mistake") { marks.mistake = Number(String(say.answer).trim()) - 1; }
    if ((figure.ring === "unit" || asked === "unit") && marks.period) { d.rect("ring checked", -pitch / 2 + 3, -high - 8, marks.period * pitch - 6, 2 * high + 16, 14); }
    if ((figure.ring === "mistake" || asked === "mistake") && marks.mistake !== null && marks.mistake >= 0 && marks.mistake < names.length) {
      d.circle("ring checked", marks.mistake * pitch, 0, Math.max(pitch / 2 - 2, high + 6));
    }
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
      // A shape filled with a colour carries the colour's texture as well, for a copy in black and white.
      function filled() {
        if (!has(COLOURS, item.fill)) { return; }
        d.colours[item.fill] = true;
        d.parts.push(textured(item.fill, d.parts[d.parts.length - 1]));
      }
      if (Array.isArray(item.polygon)) {
        var corners = item.polygon.map(function (c) { return [X(c[0]), Y(c[1])]; });
        d.shape(paint, corners);
        filled();
        bounds[n] = boxOf(corners);
        return;
      }
      if (item.circle !== undefined) {
        var radius = (Number(item.circle) || 0) * UNIT;
        d.circle(paint, x, y, radius);
        filled();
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
  var ES_SPIN_COLOURS = { red: "rojo", orange: "naranja", yellow: "amarillo", green: "verde", blue: "azul",
    purple: "morado", pink: "rosa", brown: "marrón", gray: "gris", black: "negro", white: "blanco" };
  function spinner(figure, rich, say) {
    var d = new Drawing(), parts = figure.spinner, R = 80, from = 0;
    // Each part is its share of the circle: the parts are equal, unless sizes says how large each is.
    var sizes = Array.isArray(figure.sizes) && figure.sizes.length === parts.length && figure.sizes.every(function (size) { return size > 0; }) ?
      figure.sizes : parts.map(function () { return 1; });
    var whole = sum(sizes), turns = sizes.map(function (size) { var start = from; from += size / whole * 2 * Math.PI; return [start, from - start]; });
    function at(angle, reach) { return [reach * Math.sin(angle), -reach * Math.cos(angle)]; }
    d.room(-R, -R).room(R, R);
    parts.forEach(function (what, i) {
      var a = at(turns[i][0], R), b = at(turns[i][0] + turns[i][1], R), colour = typeof what === "string" && has(COLOURS, what);
      d.parts.push('<path class="sector' + (colour ? " c-" + what : "") + '" d="M0 0 L' + r(a[0]) + " " + r(a[1]) +
        " A" + R + " " + R + " 0 " + (turns[i][1] > Math.PI ? 1 : 0) + " 1 " + r(b[0]) + " " + r(b[1]) + ' Z"/>');
      if (colour) { d.colours[what] = true; d.parts.push(textured(what, d.parts[d.parts.length - 1])); }
    });
    // What a part holds stands in its middle: nearer the rim, and smaller, in a part too thin to hold it further in.
    var esOnly = say && say.languages && say.languages.length === 1 && say.languages[0] === "es";
    parts.forEach(function (what, i) {
      var turn = turns[i][1], thin = turn < 0.7, reach = R * (thin ? 0.72 : 0.58), middle = at(turns[i][0] + turn / 2, reach);
      if (typeof what === "number") { return thin ? d.text(String(what), middle[0], middle[1]) : d.numeral(what, middle[0], middle[1]); }
      if (has(COLOURS, what)) { return d.small(esOnly ? ES_SPIN_COLOURS[what] : what, middle[0], middle[1]); }
      thing(d, what, middle[0], middle[1], Math.min(2.2, 1.1 + 2.2 / parts.length, reach * turn / 26) * named(what).scale);
    });
    d.circle("pin", 0, 0, 3.5);
    return d.done("spinner", String(parts.length));
  }

  // A bar graph: {bar_graph: [[name, number], ...], step, top, from, title, axes, joined, flat, legend, unit, stacked,
  // share}. The scale counts in steps from 0 to top. A name with two or three numbers stands that many bars side by
  // side, each in its own tone, and legend says which is which; stacked sets them one on another, up to four, and
  // share draws every stacked bar as 100%. flat lays the bars on their side, from one line at the left, with the
  // scale along the bottom. A bar of 0 is not drawn: it is for the student. A bar below 0 hangs from the line at 0.
  // axes names what the bars are, then what the scale counts, and unit is written with every number of the scale.
  var SERIES = ["", " second", " third", " fourth"];
  function barGraph(figure, rich, say) {
    var d = new Drawing(say.marked), rows = figure.bar_graph, flat = figure.flat === true, many = rows[0].length - 1, i;
    var stacked = figure.stacked === true && many > 1, share = stacked && figure.share === true;
    var step = exact(figure.step === undefined ? (share ? 20 : 1) : figure.step), by = step.toNumber();
    // What each bar stands for. Stacked, a name has one bar, as tall as its numbers together. As a share, each
    // number is its part of 100.
    var counts = rows.map(function (row) { return row.slice(1).map(number); });
    if (share) { counts = counts.map(function (row) { var whole = sum(row); return row.map(function (count) { return whole ? count / whole * 100 : 0; }); }); }
    var heights = [].concat.apply([], counts.map(function (row) { return stacked ? [sum(row)] : row; }));
    var tallest = Math.max.apply(null, heights), least = Math.min.apply(null, heights.concat(0));
    // from: where the scale starts when that is not 0. The bars are then only as tall as what is above it. With a
    // bar below 0 the scale starts at the first line at or below the lowest bar, and the bars hang from the line at 0.
    var low = least < 0 ? step.mul(Math.floor(least / by + 1e-9)) : exact(figure.from === undefined ? 0 : figure.from), from = low.toNumber();
    var top = share ? 100 : figure.top !== undefined ? number(figure.top) : from + Math.max(by, Math.ceil((tallest - from) / by - 1e-9) * by);
    var lines = Math.round((top - from) / by), base = least < 0 ? -from / by : 0;
    var names = rows.map(function (row) { return say(row[0]); });
    var decimal = /\./.test([figure.step, figure.top, figure.from].concat(share ? [] : [].concat.apply([], rows.map(function (row) { return row.slice(1); }))).join(" "));
    var unit = share ? "%" : typeof figure.unit === "string" ? figure.unit : "";
    // A number along the scale is printed as the kit prints any number: 400,000 and not 400000, with its unit.
    function scaled(n) {
      var value = low.add(step.mul(n)), below = value.toNumber() < 0, size = below ? value.mul(-1) : value;
      // Money is written as money, $1,000, with its cents where any number of the graph has them.
      var text = unit === "$" ? Core.show(size, "money") : Core.show(size, decimal ? "decimal" : "mixed") + unit;
      return (below ? "-" : "") + (unit === "$" && !decimal ? text.replace(/\.00$/, "") : text);
    }
    var widest = 0;
    for (i = 0; i <= lines; i++) { widest = Math.max(widest, plainWide(scaled(i))); }
    // rise: how far apart the lines of the scale are. slot: the room each name has. group: how much of it its bars fill.
    var beside = stacked ? 1 : many;
    var rise = flat ? Math.max(widest + 10, Math.min(34, 260 / lines)) : Math.max(14, Math.min(26, 200 / lines));
    var slot = flat ? (beside > 1 ? beside * 15 + 14 : 34) :
      Math.max.apply(null, [beside > 1 ? beside * 20 + 16 : 44].concat(names.map(function (name) { return wideOf(name) + 14; })));
    var group = figure.joined ? slot : beside > 1 ? slot - (flat ? 14 : 16) : slot * 0.62, bar = group / beside;
    var high = lines * rise, wide = rows.length * slot;   // how long the scale is, and how long the side the names are on
    // A line of the graph, each end so far along the names and so far up the scale. A flat graph swaps the two.
    function line(css, along1, up1, along2, up2) {
      if (flat) { d.line(css, up1, along1, up2, along2); } else { d.line(css, along1, -up1, along2, -up2); }
    }
    // A bar, or a part of one: so far along the names, from so far up the scale and so tall.
    function column(css, along, up, tall) {
      if (flat) { d.rect(css, up, along, tall, bar); } else { d.rect(css, along, -up - tall, bar, tall); }
    }
    for (i = 0; i <= lines; i++) {
      if (i) { line("grid", 0, i * rise, wide, i * rise); }
      if (flat) { d.text(scaled(i), i * rise, wide + 16); } else { d.text(scaled(i), -8, -i * rise, true); }
    }
    rows.forEach(function (row, n) {
      var under = 0;
      counts[n].forEach(function (count, k) {
        var at = n * slot + (slot - group) / 2 + (stacked ? 0 : k * bar);
        if (stacked) {
          if (count > 0) { column("column" + SERIES[k], at, under / by * rise, count / by * rise); }
          under += count;
          return;
        }
        if (!count || (least >= 0 && count <= from)) { return; }
        var reach = (least < 0 ? count : count - from) / by * rise;
        column("column" + SERIES[k], at, base * rise + Math.min(0, reach), Math.abs(reach));
      });
      if (names[n] === "") { return; }
      if (flat) { d.text(names[n], -8, n * slot + slot / 2, true); } else { d.text(names[n], n * slot + slot / 2, 16); }
    });
    if (least < 0) { line("grid", 0, 0, wide, 0); }
    line("axis", 0, base * rise, wide, base * rise);
    if (flat) { d.line("axis", 0, wide, high, wide); } else { d.line("axis", 0, 0, 0, -high); }
    if (from > 0) { scaleBreak(d, flat, 0, flat ? wide : 0); }
    var title = say(figure.title), axes = (figure.axes || []).map(say), legend = (figure.legend || []).map(say);
    var across = flat ? high : wide, roof = flat ? 0 : -high;   // how wide the bars' part is drawn, and where its top is
    if (title) { d.text(title, across / 2, roof - 20); }
    if (flat) {
      var longest = Math.max.apply(null, [0].concat(names.map(function (name) { return wideOf(name); })));
      if (axes[0]) { d.turned(axes[0], -8 - longest - 16, wide / 2); }
      if (axes[1]) { d.text(axes[1], high / 2, wide + 38); }
    } else {
      if (axes[0]) { d.text(axes[0], wide / 2, 38); }
      if (axes[1]) { d.turned(axes[1], -8 - widest - 16, -high / 2); }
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
    var widest = Math.max.apply(null, labels.map(function (label) { return wideOf(label) + 8; }));
    var gap = Math.max(26, Math.min(46, 420 / count), widest), every = 1;
    // A scale of many steps is drawn closer, and only some of its ticks are numbered.
    if (count > 24) {
      gap = Math.max(8, 600 / count);
      every = [1, 2, 4, 5, 10, 20, 25, 50].filter(function (n) { return n * gap >= widest; })[0] || 50;
    }
    var long = count * gap;
    d.line("axis", -18, 0, long + 18, 0);
    d.shape("arrow", [[-27, 0], [-17, -5], [-17, 5]]);
    d.shape("arrow", [[long + 27, 0], [long + 17, -5], [long + 17, 5]]);
    labels.forEach(function (label, n) {
      var numbered = n % every === 0;
      d.line(numbered ? "tick major" : "tick", n * gap, numbered ? -8 : -5, n * gap, numbered ? 8 : 5);
      if (numbered) { d.text(label, n * gap, 14 + halfOf(label)); }
    });
    return { long: long, gap: gap, at: function (value) { return (number(value) - start) / span * long; } };
  }

  // A box plot: {box_plot: [least, first quarter, median, third quarter, greatest], scale, step, title, names,
  // outliers}. Over the number line, a box from the first quarter to the third with a line at the median, and a
  // whisker out to each end. A list of such lists is that many box plots on the one scale, each with its name.
  function boxPlot(figure, rich, say) {
    var d = new Drawing(say.marked), line = scaled(d, figure), half = 14, title = say(figure.title);
    var several = Array.isArray(figure.box_plot[0]), plots = several ? figure.box_plot : [figure.box_plot], names = (figure.names || []).map(say);
    var beyond = figure.outliers === undefined ? [] : several ? figure.outliers : [figure.outliers];
    // The first plot is at the top, and each one after it under the last, down to the number line.
    plots.forEach(function (five, n) {
      var v = five.map(line.at), y = -36 - (plots.length - 1 - n) * 42;
      d.line("whisker", v[0], y, v[1], y);
      d.line("whisker", v[3], y, v[4], y);
      d.line("whisker", v[0], y - 7, v[0], y + 7);
      d.line("whisker", v[4], y - 7, v[4], y + 7);
      d.rect("column", v[1], y - half, v[3] - v[1], 2 * half);
      d.line("median", v[2], y - half, v[2], y + half);
      // A value far outside is a dot of its own, beyond the whisker.
      (Array.isArray(beyond[n]) ? beyond[n] : []).forEach(function (value) { d.circle("outlier", line.at(value), y, 3.2); });
      if (names[n]) { d.text(names[n], -36, y, true); }
    });
    if (title) { d.text(title, line.long / 2, -36 - (plots.length - 1) * 42 - half - 18); }
    return d.done("box_plot", (title ? title + ": " : "") + plots.map(function (five, n) { return (names[n] ? names[n] + " " : "") + five.join(", "); }).join("; "));
  }

  // A circle graph: {circle_graph: [[name, number], ...], numbers, title}. A circle cut into parts, each as large as
  // its number's share of the total, the first starting at the top and the rest following clockwise. Beside each
  // part is its name, and its number unless numbers is false. Each part has its own colour.
  var SHARES = ["blue", "yellow", "green", "orange", "purple", "pink", "red", "brown"];
  function circleGraph(figure, rich, say) {
    var d = new Drawing(say.marked), rows = figure.circle_graph, R = 70, sizes = rows.map(function (row) { return number(row[1]); }), total = sum(sizes), from = 0;
    var unit = typeof figure.unit === "string" ? figure.unit : "";
    function at(angle, reach) { return [reach * Math.sin(angle), -reach * Math.cos(angle)]; }
    d.room(-R, -R).room(R, R);
    var names = rows.map(function (row) { return (say(row[0]) + (figure.numbers === false ? "" : " " + (unit === "$" ? "$" : "") + row[1] + (unit === "$" ? "" : unit))).trim(); });
    rows.forEach(function (row, n) {
      var turn = sizes[n] / total * 2 * Math.PI, a = at(from, R), b = at(from + turn, R), middle = from + turn / 2, beside = at(middle, R + 12);
      d.parts.push('<path class="sector filled c-' + SHARES[n % SHARES.length] + '" d="M0 0 L' + r(a[0]) + " " + r(a[1]) + " A" + R + " " + R + " 0 " +
        (turn > Math.PI ? 1 : 0) + " 1 " + r(b[0]) + " " + r(b[1]) + ' Z"/>');
      if (names[n] !== "") { d.text(names[n], beside[0] + Math.sin(middle) * wideOf(names[n]) / 2, beside[1] - Math.cos(middle) * 8); }
      from += turn;
    });
    var title = say(figure.title);
    if (title) { d.text(title, 0, d.top - 16); }
    return d.done("circle_graph", (title ? title + ": " : "") + names.join(", "));
  }

  // A line plot: {line_plot: [values], scale: [from, to], step, title, names}. A number line with every step numbered,
  // and over it one mark for each value, stacked where a number comes more than once. With no values it keeps room
  // above the line for the student's own marks. A list of lists is that many plots, each over its own copy of the scale.
  function linePlot(figure, rich, say) {
    var several = figure.line_plot.length > 0 && Array.isArray(figure.line_plot[0]), sets = several ? figure.line_plot : [figure.line_plot];
    var d = new Drawing(say.marked), names = (figure.names || []).map(say), title = say(figure.title), long = 0, down = 0;
    sets.forEach(function (values, n) {
      var one = several ? new Drawing(say.marked) : d, line = scaled(one, figure), stacks = {}, seen = {}, most = 0;
      values.forEach(function (value) {
        var place = String(r(line.at(value)));
        stacks[place] = (stacks[place] || 0) + 1;
        most = Math.max(most, stacks[place]);
      });
      // A tall stack is drawn closer, with smaller marks: dots, where a cross would be too small to see.
      var pitch = Math.max(4.5, Math.min(16, 200 / Math.max(1, most))), reach = Math.min(5 * pitch / 16, line.gap * 0.38);
      values.forEach(function (value) {
        var x = line.at(value), place = String(r(x)), y = -12 - pitch / 2 - (seen[place] || 0) * pitch;
        seen[place] = (seen[place] || 0) + 1;
        one.room(x - reach, y - reach).room(x + reach, y + reach);
        if (pitch >= 10 && reach >= 3) {
          one.parts.push('<path class="ex" d="M ' + r(x - reach) + " " + r(y - reach) + " L " + r(x + reach) + " " + r(y + reach) + " M " + r(x - reach) + " " + r(y + reach) + " L " + r(x + reach) + " " + r(y - reach) + '"/>');
        } else {
          one.parts.push('<circle class="dot" cx="' + r(x) + '" cy="' + r(y) + '" r="' + r(Math.min(pitch * 0.4, line.gap * 0.38)) + '"/>');
        }
      });
      one.room(0, -14 - (values.length ? most * pitch : 64));
      long = line.long;
      if (!several) { return; }
      // Each plot of several has the scale under it, and its name beside its first row of marks.
      if (names[n]) { one.text(names[n], -36, -20, true); }
      var shift = down - one.top;
      d.parts.push('<g transform="translate(0 ' + r(shift) + ')">' + one.parts.join("") + "</g>");
      d.room(one.left, down).room(one.right, down + one.bottom - one.top);
      down += one.bottom - one.top + 10;
    });
    if (title) { d.text(title, long / 2, d.top - 14); }
    var said = sets.map(function (values, n) { return (names[n] ? names[n] + " " : "") + values.join(", "); }).join("; ");
    return d.done("line_plot", (title ? title + ": " : "") + (said || figure.scale[0] + " – " + figure.scale[1]));
  }

  // A histogram: {histogram: [counts], edges: [numbers], density, step, top, title, axes}. Over each class a bar as wide
  // as the class and as tall as its count, or with density as tall as its count for each unit of its width, so that
  // its area is its count. "" leaves a bar for the student to draw.
  function histogram(figure, rich, say) {
    var d = new Drawing(say.marked), counts = figure.histogram, edges = figure.edges.map(number), dense = figure.density === true, i;
    var heights = counts.map(function (count, n) { return count === "" ? null : dense ? number(count) / (edges[n + 1] - edges[n]) : number(count); });
    var tallest = Math.max.apply(null, [0].concat(heights.filter(function (one) { return one !== null; })));
    var step = exact(figure.step === undefined ? 1 : figure.step), by = step.toNumber();
    var top = figure.top !== undefined ? number(figure.top) : Math.max(by, Math.ceil(tallest / by - 1e-9) * by), lines = Math.round(top / by);
    var decimal = /\./.test([figure.step, figure.top].join(" "));
    var labels = figure.edges.map(function (edge) { return Core.show(exact(edge), /\./.test(String(edge)) ? "decimal" : "mixed"); });
    var span = edges[edges.length - 1] - edges[0], narrow = Math.min.apply(null, edges.slice(1).map(function (edge, n) { return edge - edges[n]; }));
    var widest = Math.max.apply(null, labels.map(function (label) { return wideOf(label); })), marks = [];
    for (i = 0; i <= lines; i++) { marks.push(Core.show(step.mul(i), decimal ? "decimal" : "mixed")); }
    // Wide enough for the narrowest class to hold the name of its edge, within what a page holds.
    var wide = Math.max(180, Math.min(460, span / narrow * (widest + 10))), rise = Math.max(14, Math.min(26, 200 / lines)), high = lines * rise;
    function X(value) { return (value - edges[0]) / span * wide; }
    marks.forEach(function (mark, n) {
      if (n) { d.line("grid", 0, -n * rise, wide, -n * rise); }
      d.text(mark, -8, -n * rise, true);
    });
    heights.forEach(function (tall, n) {
      if (tall !== null && tall > 0) { d.rect("column", X(edges[n]), -tall / by * rise, X(edges[n + 1]) - X(edges[n]), tall / by * rise); }
    });
    d.line("axis", 0, 0, wide, 0);
    d.line("axis", 0, 0, 0, -high);
    // The edge of each class is named under it. Where the names would run into one another, every second edge is
    // named, or every fifth or tenth: the fewest left out that gives each name room.
    function clear(every) {
      var last = -Infinity;
      return labels.every(function (label, n) {
        if (n % every) { return true; }
        var x = X(edges[n]), half = wideOf(label) / 2, fits = x - half >= last + 5;
        last = x + half;
        return fits;
      });
    }
    var every = [1, 2, 4, 5, 10, 20].filter(clear)[0] || 20;
    labels.forEach(function (label, n) {
      var x = X(edges[n]);
      d.line("tick", x, 0, x, 5);
      if (n % every === 0) { d.text(label, x, 16 + halfOf(label) - 8); }
    });
    var title = say(figure.title), axes = (figure.axes || []).map(say);
    if (title) { d.text(title, wide / 2, -high - 20); }
    if (axes[0]) { d.text(axes[0], wide / 2, 38); }
    if (axes[1]) { d.turned(axes[1], -8 - Math.max.apply(null, marks.map(plainWide)) - 16, -high / 2); }
    return d.done("histogram", (title ? title + ": " : "") + counts.map(function (count, n) { return labels[n] + " – " + labels[n + 1] + ": " + (count === "" ? "?" : count); }).join(", "));
  }

  // A stem-and-leaf plot: {stem_leaf: [values], leaf, names, title}. The data is sorted, and the last digit of each
  // value, its leaf, is set beside what stands before it, its stem. Two lists are set back to back, the leaves of
  // the first running left from the stems. Under the plot a key reads one value. leaf is what a leaf counts: 1
  // unless it says otherwise.
  function stemLeaf(figure, rich, say) {
    var d = new Drawing(say.marked), two = Array.isArray(figure.stem_leaf[0]), sets = two ? figure.stem_leaf : [figure.stem_leaf];
    var unit = exact(figure.leaf === undefined ? 1 : figure.leaf), size = unit.toNumber(), names = (figure.names || []).map(say), title = say(figure.title);
    var counts = sets.map(function (set) {
      return (Array.isArray(set) ? set : []).map(function (value) { return Math.round(number(value) / size); }).sort(function (a, b) { return a - b; });
    });
    var all = [].concat.apply([], counts);
    if (!all.length) { d.room(0, 0).room(60, 30); return d.done("stem_leaf", ""); }
    var low = Math.floor(Math.min.apply(null, all) / 10), high = Math.floor(Math.max.apply(null, all) / 10), row = 22, gap = 15;
    var stems = Math.max(plainWide(String(low)), plainWide(String(high))) + 18, tall = (high - low + 1) * row;
    // The stems stand between 0 and `stems` across. Leaves run right from there, and those of the first of two lists left from 0.
    var right = counts[two ? 1 : 0], left = two ? counts[0] : [], most = [3, 3];
    function leaves(list, stem, y, side) {
      list.filter(function (count) { return Math.floor(count / 10) === stem; }).forEach(function (count, k) {
        d.text(String(count % 10), side ? stems + 12 + k * gap : -12 - k * gap, y);
        most[side] = Math.max(most[side], k + 1);
      });
    }
    for (var stem = low; stem <= high; stem++) {
      var y = (stem - low) * row + row / 2;
      d.text(String(stem), stems / 2, y);
      leaves(right, stem, y, 1);
      leaves(left, stem, y, 0);
    }
    d.line("rule", stems, 0, stems, tall);
    d.room(stems + 6 + most[1] * gap, 0);
    if (two) {
      d.line("rule", 0, 0, 0, tall);
      d.room(-6 - most[0] * gap, 0);
      if (names[0]) { d.text(names[0], -6 - most[0] * gap / 2, -14); }
      if (names[1]) { d.text(names[1], stems + 6 + most[1] * gap / 2, -14); }
    }
    if (title) { d.text(title, two ? stems / 2 : (stems + 6 + most[1] * gap) / 2, two && (names[0] || names[1]) ? -36 : -16); }
    // The key reads one value of the plot: its stem, its leaf and what the two make.
    var shown = right.length ? right[0] : all[0];
    var key = Math.floor(shown / 10) + " | " + shown % 10 + " = " + Core.show(unit.mul(shown), size < 1 ? "decimal" : "mixed");
    d.text(key, two ? stems / 2 : Math.max(plainWide(key) / 2, (stems + 6 + most[1] * gap) / 2), tall + 18);
    return d.done("stem_leaf", (title ? title + ": " : "") + sets.map(function (set, n) { return (names[n] ? names[n] + " " : "") + (Array.isArray(set) ? set : []).join(", "); }).join("; "));
  }

  // A chart of jobs against time: {gantt: [[name, start, end], ...] or ["A 3", "B 2 A", ...], step, unit, critical,
  // title}. A bar for each job, from when it starts to when it ends, over a scale of time. Jobs given the way
  // Schedule takes them start as soon as the jobs before them are done, and critical draws those that set the
  // least time for them all in a darker tone. The engine works the chart out (Core.gantt).
  function gantt(figure, rich, say) {
    var d = new Drawing(say.marked), plan = Core.gantt(figure), rows = plan.rows, row = 26, labels = [], i;
    if (!rows.length) { d.room(0, 0).room(60, 30); return d.done("gantt", ""); }
    var names = rows.map(function (job) { return say(job.name); }), step = plan.step, lines = Math.max(1, Math.ceil(plan.end / step - 1e-9));
    for (i = 0; i <= lines; i++) { labels.push(Core.show(exact(String(r(i * step))), "decimal")); }
    var gap = Math.max.apply(null, [Math.min(34, 420 / lines)].concat(labels.map(function (label) { return plainWide(label) + 8; })));
    var wide = lines * gap, tall = rows.length * row;
    for (i = 0; i <= lines; i++) {
      d.line(i ? "grid" : "axis", i * gap, 0, i * gap, tall);
      d.text(labels[i], i * gap, tall + 16);
    }
    rows.forEach(function (job, n) {
      d.rect("column" + (job.critical && figure.critical === true ? " second" : ""), job.start / step * gap, n * row + 5, (job.end - job.start) / step * gap, row - 10);
      if (names[n] !== "") { d.text(names[n], -8, n * row + row / 2, true); }
    });
    d.line("axis", 0, tall, wide, tall);
    var unit = say(figure.unit), title = say(figure.title);
    if (unit) { d.text(unit, wide / 2, tall + 38); }
    if (title) { d.text(title, wide / 2, -16); }
    return d.done("gantt", (title ? title + ": " : "") + rows.map(function (job, n) { return names[n] + " " + r(job.start) + " – " + r(job.end); }).join(", "));
  }

  // ---- Curves, for a plane and for the pictures built like one ----
  var Plot = Core.plot;
  // Fewer points for the same curve: a point is dropped where the line between the ones kept passes within
  // `within` of it.
  function thinned(points, within) {
    if (points.length < 3) { return points; }
    var keep = [], stack = [[0, points.length - 1]];
    keep[0] = keep[points.length - 1] = true;
    while (stack.length) {
      var span = stack.pop(), a = points[span[0]], b = points[span[1]], worst = 0, at = -1;
      var dx = b[0] - a[0], dy = b[1] - a[1], long = Math.hypot(dx, dy);
      for (var i = span[0] + 1; i < span[1]; i++) {
        var p = points[i], off = long ? Math.abs((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / long : Math.hypot(p[0] - a[0], p[1] - a[1]);
        if (off > worst) { worst = off; at = i; }
      }
      if (worst > within) { keep[at] = true; stack.push([span[0], at], [at, span[1]]); }
    }
    return points.filter(function (p, i) { return keep[i]; });
  }
  // The parts of a run of points that lie in a box, each cut off on the box's edge where the run leaves it.
  function boxed(points, box) {
    var pieces = [], piece = [];
    function end() { if (piece.length > 1) { pieces.push(piece); } piece = []; }
    for (var i = 1; i < points.length; i++) {
      var a = points[i - 1], b = points[i], dx = b[0] - a[0], dy = b[1] - a[1], t0 = 0, t1 = 1, out = false;
      [[-dx, a[0] - box.left], [dx, box.right - a[0]], [-dy, a[1] - box.top], [dy, box.bottom - a[1]]].forEach(function (side) {
        if (out) { return; }
        if (side[0] === 0) { out = side[1] < -1e-9; return; }
        var t = side[1] / side[0];
        if (side[0] < 0) { if (t > t1) { out = true; } else if (t > t0) { t0 = t; } }
        else if (t < t0) { out = true; } else if (t < t1) { t1 = t; }
      });
      if (out) { end(); continue; }
      if (t0 > 0 || !piece.length) { end(); piece = [[a[0] + t0 * dx, a[1] + t0 * dy]]; }
      piece.push([a[0] + t1 * dx, a[1] + t1 * dy]);
      if (t1 < 1) { end(); }
    }
    end();
    return pieces;
  }
  function pathOf(pieces) {
    return pieces.map(function (piece) {
      return piece.map(function (p, i) { return (i ? "L " : "M ") + r(p[0]) + " " + r(p[1]); }).join(" ");
    }).join(" ");
  }
  // How long a run of points is, and the place a share of the way along it, with the way the run heads there.
  function alongOf(pieces, share) {
    var total = 0, lengths = pieces.map(function (piece) {
      var sum = 0;
      for (var i = 1; i < piece.length; i++) { sum += Math.hypot(piece[i][0] - piece[i - 1][0], piece[i][1] - piece[i - 1][1]); }
      total += sum;
      return sum;
    });
    var left = total * share;
    for (var n = 0; n < pieces.length; n++) {
      if (left > lengths[n] && n < pieces.length - 1) { left -= lengths[n]; continue; }
      for (var i = 1; i < pieces[n].length; i++) {
        var a = pieces[n][i - 1], b = pieces[n][i], step = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (left <= step || i === pieces[n].length - 1) {
          var t = step ? Math.min(1, left / step) : 0;
          return { at: [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])], way: step ? [(b[0] - a[0]) / step, (b[1] - a[1]) / step] : [1, 0], total: total };
        }
        left -= step;
      }
    }
    return null;
  }
  // A frame is where a curve is drawn: place(x, y) is where a pair of numbers lies in the drawing, across(s) and
  // up(s) are the numbers so many grid squares along each axis, and box is the frame's edges.
  // The graph of y = f(x) between two places along the x axis, counted in grid squares. A piece ends where the
  // function has no value or jumps, as 1/x does at 0: between two places next to each other the graph is looked
  // at again and again, closer each time, until it is seen to go on or to break.
  function tracedGraph(frame, f, from, to) {
    var pieces = [], piece = [], COUNT = 240, DEEP = 14, top = frame.box.top, bottom = frame.box.bottom;
    function at(s) { var x = frame.across(s), p = frame.place(x, f(x)); return [p[0], isFinite(p[1]) ? p[1] : NaN, s]; }
    function cut() { if (piece.length > 1) { pieces.push(piece); } piece = []; }
    function join(p, q, depth) {
      var here = isFinite(p[1]), there = isFinite(q[1]);
      if (!here && !there) { return; }
      if (here && there) {
        var off = (p[1] < top && q[1] < top) || (p[1] > bottom && q[1] > bottom);
        if (off || Math.abs(q[1] - p[1]) <= 5) { piece.push(q); return; }
        if (depth === DEEP) { cut(); piece.push(q); return; }
      } else if (depth === DEEP) {
        cut();
        if (there) { piece.push(q); }
        return;
      }
      var middle = at((p[2] + q[2]) / 2);
      join(p, middle, depth + 1);
      join(middle, q, depth + 1);
    }
    var before = at(from);
    if (isFinite(before[1])) { piece.push(before); }
    for (var n = 1; n <= COUNT; n++) {
      var next = at(from + (to - from) * n / COUNT);
      join(before, next, 0);
      before = next;
    }
    cut();
    return pieces;
  }
  // A curve traced by a point: at(t) is where it is at t, in the plane's own numbers. A piece ends where it has no place.
  function tracedPath(frame, at, from, to) {
    var pieces = [], piece = [], COUNT = 480;
    for (var n = 0; n <= COUNT; n++) {
      var pair = at(from + (to - from) * n / COUNT), p = frame.place(pair[0], pair[1]);
      if (isFinite(p[0]) && isFinite(p[1])) { piece.push(p); continue; }
      if (piece.length > 1) { pieces.push(piece); }
      piece = [];
    }
    if (piece.length > 1) { pieces.push(piece); }
    return pieces;
  }
  // Where gap(x, y) is zero: the curve of an equation in x and y, as a circle is. The frame is cut into small
  // squares, the curve crosses a side of a square where the gap changes sign along it, and the crossings are
  // joined square by square. A change of sign where the gap has no value near zero, as beside x = 0 in y = 1/x,
  // is not a crossing.
  function tracedZero(frame, gap) {
    var NX = Math.max(48, Math.min(96, Math.round(frame.wide / 3))), NY = Math.max(48, Math.min(96, Math.round(frame.high / 3)));
    var xs = [], ys = [], values = [], i, j;
    for (i = 0; i <= NX; i++) { xs.push(frame.across(frame.count[0] * i / NX)); }
    for (j = 0; j <= NY; j++) { ys.push(frame.up(frame.count[1] * j / NY)); }
    for (j = 0; j <= NY; j++) {
      values.push([]);
      for (i = 0; i <= NX; i++) { values[j].push(gap(xs[i], ys[j])); }
    }
    var crossings = {}, links = {};
    // Where the curve crosses the side from one corner to the next: found by halving, so a curved gap is met too.
    function crossing(key, x1, y1, v1, x2, y2, v2) {
      if (has(crossings, key)) { return crossings[key]; }
      var a = [x1, y1, v1], b = [x2, y2, v2];
      for (var n = 0; n < 24; n++) {
        var t = a[2] / (a[2] - b[2]);
        if (!(t > 0.02 && t < 0.98)) { t = 0.5; }
        var m = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
        m.push(gap(m[0], m[1]));
        if (!isFinite(m[2])) { return (crossings[key] = null); }
        if (m[2] === 0) { a = b = m; break; }
        if ((m[2] >= 0) === (a[2] >= 0)) { a = m; } else { b = m; }
      }
      var size = Math.max(Math.abs(v1), Math.abs(v2));
      if (Math.abs(a[2]) > size || Math.abs(b[2]) > size) { return (crossings[key] = null); }
      var place = frame.place((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      return (crossings[key] = isFinite(place[0]) && isFinite(place[1]) ? place : null);
    }
    function link(one, other) {
      if (!crossings[one] || !crossings[other]) { return; }
      (links[one] = links[one] || []).push(other);
      (links[other] = links[other] || []).push(one);
    }
    for (j = 0; j < NY; j++) {
      for (i = 0; i < NX; i++) {
        var v = [values[j][i], values[j][i + 1], values[j + 1][i + 1], values[j + 1][i]];
        if (!v.every(isFinite)) { continue; }
        var up = v.map(function (one) { return one >= 0; });
        if (up[0] === up[1] && up[1] === up[2] && up[2] === up[3]) { continue; }
        // The four sides: below, right, above, left. Each has its own name, shared with the square on its other side.
        var sides = [
          up[0] !== up[1] ? ["h" + i + "," + j, xs[i], ys[j], v[0], xs[i + 1], ys[j], v[1]] : null,
          up[1] !== up[2] ? ["v" + (i + 1) + "," + j, xs[i + 1], ys[j], v[1], xs[i + 1], ys[j + 1], v[2]] : null,
          up[3] !== up[2] ? ["h" + i + "," + (j + 1), xs[i], ys[j + 1], v[3], xs[i + 1], ys[j + 1], v[2]] : null,
          up[0] !== up[3] ? ["v" + i + "," + j, xs[i], ys[j], v[0], xs[i], ys[j + 1], v[3]] : null
        ].map(function (side) { if (side) { crossing.apply(null, side); } return side ? side[0] : null; });
        var crossed = sides.filter(Boolean);
        if (crossed.length === 2) { link(crossed[0], crossed[1]); continue; }
        // All four: two corners across from each other are cut off, the two that differ from the middle.
        var middle = gap((xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2) >= 0;
        if (up[0] !== middle) { link(sides[0], sides[3]); link(sides[1], sides[2]); } else { link(sides[0], sides[1]); link(sides[2], sides[3]); }
      }
    }
    // The crossings joined into runs: each from an end, and then the rings that have none.
    var pieces = [], used = {};
    function run(start) {
      var piece = [crossings[start]], at = start, next;
      used[start] = true;
      for (;;) {
        next = (links[at] || []).filter(function (key) { return !used[key]; })[0];
        if (!next) { break; }
        used[next] = true; piece.push(crossings[next]); at = next;
      }
      // A ring comes back to where it began.
      if ((links[at] || []).indexOf(start) >= 0 && piece.length > 2) { piece.push(crossings[start]); }
      return piece;
    }
    var keys = Object.keys(links);
    keys.forEach(function (key) { if (!used[key] && links[key].length === 1) { pieces.push(run(key)); } });
    keys.forEach(function (key) { if (!used[key]) { pieces.push(run(key)); } });
    return pieces.filter(function (piece) { return piece.length > 1; });
  }
  // The part of a frame where every inequality holds, as shapes to fill. The frame is crossed in upright strips;
  // in each the stretches where they all hold are found, and the stretches of strips next to each other are joined
  // into shapes. Where a stretch begins, ends, splits or closes between two strips, the place is found by halving.
  function tracedRegion(frame, holds) {
    var ROWS = 120, STRIPS = 120, nx = frame.count[0], ny = frame.count[1];
    function inside(s, u) { return holds(frame.across(s), frame.up(u)); }
    function strip(s) {
      var runs = [], open = null, last = inside(s, 0), u, k;
      function edge(lo, hi, want) {   // between lo, where it is `want`, and hi, where it is not
        for (var n = 0; n < 30; n++) { var mid = (lo + hi) / 2; if (inside(s, mid) === want) { lo = mid; } else { hi = mid; } }
        return lo;
      }
      if (last) { open = 0; }
      for (k = 1; k <= ROWS; k++) {
        u = ny * k / ROWS;
        var now = inside(s, u), before = ny * (k - 1) / ROWS;
        if (now && !last) { open = edge(u, before, true); }
        if (!now && last) { runs.push([open, edge(before, u, true)]); open = null; }
        last = now;
      }
      if (open !== null) { runs.push([open, ny]); }
      return { s: s, runs: runs };
    }
    function same(a, b) {
      return a.runs.length === b.runs.length && a.runs.every(function (run, n) { return run[0] <= b.runs[n][1] && b.runs[n][0] <= run[1]; });
    }
    var shapes = [], bands = [], before = null;
    function close() { bands.forEach(function (band) { if (band.top.length > 1) { shapes.push(band); } }); bands = []; }
    function add(column) {
      if (!bands.length) { bands = column.runs.map(function () { return { top: [], bottom: [] }; }); }
      column.runs.forEach(function (run, n) { bands[n].bottom.push([column.s, run[0]]); bands[n].top.push([column.s, run[1]]); });
      before = column;
    }
    function reach(column, tries) {
      if (!before || same(before, column)) { add(column); return; }
      // Something changes between the two strips: the last place still like the one before, and the first unlike it.
      var lo = before, hi = column;
      for (var n = 0; n < 34; n++) {
        var mid = strip((lo.s + hi.s) / 2);
        if (same(before, mid)) { lo = mid; } else { hi = mid; }
      }
      if (lo !== before) { add(lo); }
      close();
      before = null;
      if (hi === column || tries > 8) { add(column); return; }
      add(hi);
      reach(column, tries + 1);
    }
    for (var n = 0; n <= STRIPS; n++) { reach(strip(nx * n / STRIPS), 0); }
    close();
    function inFrame(pair) { return frame.place(frame.across(pair[0]), frame.up(pair[1])); }
    return shapes.map(function (band) {
      return thinned(band.top.map(inFrame), 0.15).concat(thinned(band.bottom.map(inFrame), 0.15).reverse());
    });
  }

  // What follows the numbers of a point, a segment, a ray or a line: how it is drawn, and its name. "open" and
  // "closed" are the dots at its ends, in the order of the ends, and one of them alone is both.
  var HOWS = ["open", "closed", "dashed", "arrow"];
  function drawnHow(row, count, say) {
    var how = { name: "", ends: [] };
    row.slice(count).forEach(function (item) {
      if (item === "open" || item === "closed") { how.ends.push(item); }
      else if (typeof item === "string" && HOWS.indexOf(item) >= 0) { how[item] = true; }
      else { how.name = say(item); }
    });
    if (how.ends.length === 1) { how.ends.push(how.ends[0]); }
    return how;
  }
  // One axis of a plane: how many grid lines it has, where a number lies along it, counted in grid squares, and what
  // is written at each line. An axis that counts in powers of ten has a line for each power.
  function axisOf(span, step, log) {
    if (log) {
      var low = Math.round(Math.log10(Plot.number(span[0]).at)), high = Math.round(Math.log10(Plot.number(span[1]).at));
      return { log: true, count: high - low, low: Math.pow(10, low), high: Math.pow(10, high), zero: 0, first: 0, below: false,
        at: function (value) { return value > 0 ? Math.log10(value) - low : NaN; },
        back: function (squares) { return Math.pow(10, squares + low); },
        label: function (n) {
          var power = low + n, text = power >= 0 ? "1" + new Array(power + 1).join("0") : "0." + new Array(-power).join("0") + "1";
          return Plot.label(text, power < 0);
        } };
    }
    var fromVal = span[0], byVal = step === undefined ? 1 : step;
    var from = Plot.number(fromVal), to = Plot.number(span[1]), by = Plot.number(byVal);
    var decimal = from.decimal || to.decimal || by.decimal;
    return { count: Math.round((to.at - from.at) / by.at), low: from.at, high: to.at,
      zero: (Math.min(Math.max(0, from.at), to.at) - from.at) / by.at, first: Math.round(from.at / by.at), below: from.at < 0,
      at: function (value) { return (value - from.at) / by.at; },
      back: function (squares) { return from.at + squares * by.at; },
      label: function (n) { return Plot.stepLabel(fromVal, byVal, n, decimal); } };
  }
  // A number of a picture, as a device counts.
  function plotted(value) { return typeof value === "number" ? value : Plot.number(value).at; }
  // A function a picture draws, read once. A number alone is the function that is always that number.
  function drawnFn(text, letter) {
    try { return Plot.fn(String(text), [letter], Plot.LEAD[letter]); } catch (error) { return null; }
  }
  // The dots and arrowheads at the ends of a curve's pieces, the arrowheads along it, and its name beside it.
  // ends: what is at its first end and at its last: "open", "closed", "arrow" or nothing. whole: whether each end
  // of what was drawn is an end of the curve itself, and not where it left the frame.
  function finish(d, frame, pieces, look) {
    if (!pieces.length) { return; }
    function head(tip, way) {
      d.shape("arrow graph-head", [tip, [tip[0] - 10 * way[0] - 4.5 * way[1], tip[1] - 10 * way[1] + 4.5 * way[0]], [tip[0] - 10 * way[0] + 4.5 * way[1], tip[1] - 10 * way[1] - 4.5 * way[0]]]);
    }
    function wayAt(piece, last) {
      var a = last ? piece[piece.length - 2] : piece[1], b = last ? piece[piece.length - 1] : piece[0], far = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [(b[0] - a[0]) / far, (b[1] - a[1]) / far];
    }
    var first = pieces[0], last = pieces[pieces.length - 1], ends = look.ends || [];
    [[first[0], wayAt(first, false), ends[0]], [last[last.length - 1], wayAt(last, true), ends[1]]].forEach(function (end) {
      if (end[2] === "arrow") { head(end[0], end[1]); }
      if (end[2] === "open" || end[2] === "closed") { d.circle(end[2] === "open" ? "point open" : "point", end[0][0], end[0][1], 4); }
    });
    // The way a point moves along it: an arrowhead a third of the way along and another two thirds.
    if (look.arrows) {
      [1 / 3, 2 / 3].forEach(function (share) { var place = alongOf(pieces, share); if (place && place.total > 60) { head([place.at[0] + 5 * place.way[0], place.at[1] + 5 * place.way[1]], place.way); } });
    }
    if (look.name) { frame.names.push([pieces, look.name]); }
  }
  // A name beside a curve or a line: to one side of it, at the first of a few places along it where the name is
  // inside the frame and clear of the names already there.
  // frame.drawn holds everything drawn in the frame, as runs of points, and frame.taken the room names and numbers
  // have taken: the name goes where it crosses the fewest of them.
  function meets(a, b, gap) { return !(a.right + gap < b.left || b.right + gap < a.left || a.bottom + gap < b.top || b.bottom + gap < a.top); }
  function nameBeside(d, frame, pieces, name) {
    var wide = wideOf(drawn(name)) + 6, best = null;
    function tried(x, y, outside) {
      var box = { left: x - wide / 2, top: y - 9, right: x + wide / 2, bottom: y + 9 }, cost = outside || 0;
      if (!outside && (box.left < frame.box.left || box.right > frame.box.right || box.top < frame.box.top || box.bottom > frame.box.bottom)) { cost += 8; }
      frame.taken.forEach(function (other) { if (!(box.right < other.left || other.right < box.left || box.bottom < other.top || other.bottom < box.top)) { cost += 4; } });
      var inner = { left: box.left + 2, top: box.top, right: box.right - 2, bottom: box.bottom };
      frame.drawn.forEach(function (run) { if (boxed(run, inner).length) { cost += 2; } });
      // A name with another line as near to it as its own curve could be read as that line's name.
      var around = { left: box.left - 9, top: box.top - 7, right: box.right + 9, bottom: box.bottom + 7 };
      frame.drawn.forEach(function (run) { if (pieces.indexOf(run) < 0 && boxed(run, around).length) { cost += 1; } });
      if (!best || cost < best.cost) { best = { x: x, y: y, box: box, cost: cost }; }
    }
    for (var step = 0; step <= 62 && !(best && best.cost === 0); step++) {
      // Four fifths of the way along first, and then farther and farther from there.
      var share = 0.8 + (step % 2 ? 1 : -1) * Math.ceil(step / 2) * 0.025;
      if (share < 0.04 || share > 0.96) { continue; }
      var place = alongOf(pieces, share);
      if (!place) { return; }
      // Straight out from the curve on either side, far enough for the whole name to clear it, and then straight
      // above it and below it.
      var out = [place.way[1], -place.way[0]], off = 6 + Math.abs(out[0]) * wide / 2 + Math.abs(out[1]) * 9;
      tried(place.at[0] + out[0] * off, place.at[1] + out[1] * off);
      tried(place.at[0] - out[0] * off, place.at[1] - out[1] * off);
      tried(place.at[0], place.at[1] - 17);
      tried(place.at[0], place.at[1] + 17);
    }
    if (!best) { return; }
    if (best.cost > 0) {
      // No clear place beside it on the plane: outside the plane then, where the curve runs off an edge of it.
      var last = pieces[pieces.length - 1], ends = [last[last.length - 1], pieces[0][0]];
      ends.forEach(function (end) {
        [0, -1, 1].forEach(function (aside) {
          if (Math.abs(end[0] - frame.box.right) < 2) { tried(end[0] + 10 + wide / 2, end[1] + aside * 19, 1); }
          else if (Math.abs(end[1] - frame.box.top) < 2) { tried(end[0] + aside * (wide / 2 + 8), end[1] - 14, 1); }
          else if (Math.abs(end[1] - frame.box.bottom) < 2) { tried(end[0] + aside * (wide / 2 + 8), end[1] + 14, 1); }
          else if (Math.abs(end[0] - frame.box.left) < 2) { tried(end[0] - 10 - wide / 2, end[1] + aside * 19, 1); }
        });
      });
    }
    frame.taken.push(best.box);
    d.text(name, best.x, best.y);
  }
  // A curve of a plane or of a polar grid, as the pieces of it that lie in the frame: a polynomial from its
  // numbers, straight pieces through points, the graph of a function of x, a path traced as t goes on, a polar
  // curve, or an equation in x and y.
  function curvePieces(frame, curve) {
    var pieces = [], from, to, f;
    function ends(first, last) {
      from = curve.from === undefined ? first : Math.max(first, frame.along(plotted(curve.from)));
      to = curve.to === undefined ? last : Math.min(last, frame.along(plotted(curve.to)));
    }
    if (curve.through) {
      pieces = [curve.through.map(function (point) { return frame.place(plotted(point[0]), plotted(point[1])); })];
    } else if (curve.poly || curve.fn !== undefined) {
      if (curve.poly) {
        var terms = curve.poly.map(plotted);
        f = function (x) { return terms.reduceRight(function (sum, term) { return sum * x + term; }, 0); };
      } else { f = drawnFn(curve.fn, "x"); }
      ends(0, frame.count[0]);
      if (f && from < to) { pieces = tracedGraph(frame, f, from, to); }
    } else if (curve.r !== undefined) {
      f = drawnFn(curve.r, "\\theta");
      var turn = curve.theta || [0, "2π"], start = plotted(turn[0]), stop = plotted(turn[1]);
      if (f) { pieces = tracedPath(frame, function (t) { var far = f(t); return [far * Math.cos(t), far * Math.sin(t)]; }, start, stop); }
    } else if (curve.x !== undefined && curve.y !== undefined) {
      var fx = drawnFn(curve.x, "t"), fy = drawnFn(curve.y, "t");
      if (fx && fy) { pieces = tracedPath(frame, function (t) { return [fx(t), fy(t)]; }, plotted(curve.t[0]), plotted(curve.t[1])); }
    } else if (curve.relation !== undefined) {
      try {
        var sides = Plot.sides(curve.relation);
        pieces = tracedZero(frame, sides[0].gap);
      } catch (error) { pieces = []; }
    }
    var out = [];
    pieces.forEach(function (piece) { boxed(piece, frame.box).forEach(function (part) { out.push(thinned(part, 0.1)); }); });
    return out;
  }
  // Whether the ends of what was drawn of a curve are ends of the curve itself: a dot is drawn only at those.
  function drawCurve(d, frame, curve, say) {
    var pieces = curvePieces(frame, curve);
    if (!pieces.length) { return; }
    var ends = typeof curve.ends === "string" ? [curve.ends, curve.ends] : (curve.ends || []).slice();
    // A dot marks an end of the curve itself, and where the curve has left the frame there is none to mark.
    var first = pieces[0][0], last = pieces[pieces.length - 1][pieces[pieces.length - 1].length - 1];
    function onEdge(p) { return Math.abs(p[1] - frame.box.top) < 0.01 || Math.abs(p[1] - frame.box.bottom) < 0.01; }
    if (ends[0] !== "arrow" && onEdge(first) && curve.relation === undefined) { ends[0] = ""; }
    if (ends[1] !== "arrow" && onEdge(last) && curve.relation === undefined) { ends[1] = ""; }
    d.parts.push('<path class="graph' + (curve.dashed ? " dashed" : "") + '" d="' + pathOf(pieces) + '"/>');
    pieces.forEach(function (piece) { frame.drawn.push(piece); piece.forEach(function (p) { d.room(p[0], p[1]); }); });
    finish(d, frame, pieces, { ends: ends, arrows: curve.arrows, name: say(curve.name) });
  }

  // A plane with two axes: {plane: [[x from, x to], [y from, y to]], step, scale, points, segments, rays, lines,
  // curves, shade, rectangles, slope_field, axes}. A grid of squares, each one step of its axis, with the axes where
  // 0 is, or along the left and bottom edges when 0 is not on the plane. A line is drawn through its two points and
  // on to the edges, and a ray from its first point. A curve is drawn from what it is: a polynomial from its
  // numbers, a function of x, an equation in x and y, a path traced as t goes on, or straight pieces through points.
  // No part of anything leaves the plane.
  // What a plane marks, for its label: each point and each segment, by its name where it has one, at its
  // coordinates. A plane of more than 40 points is a scatter of data, and its label gives how many.
  function planeSaid(figure, say) {
    function at(x, y) { return "(" + x + ", " + y + ")"; }
    var points = figure.points || [], segments = figure.segments || [];
    var said = points.length > 40 ? [String(points.length)] : points.map(function (point) {
      var name = drawnHow(point, 2, say).name;
      return (name ? name + " " : "") + keptBack(say, at(point[0], point[1]));
    });
    var lines = segments.length > 40 ? [] : segments.map(function (segment) {
      var name = drawnHow(segment, 4, say).name;
      return (name ? name + " " : "") + at(segment[0], segment[1]) + " – " + at(segment[2], segment[3]);
    });
    return (said.length ? "; " + said.join(", ") : "") + (lines.length ? "; " + lines.join(", ") : "");
  }
  function plane(figure, rich, say) {
    var d = new Drawing(say.marked), steps = figure.step || [1, 1], scale = figure.scale || [];
    var xa = axisOf(figure.plane[0], steps[0], scale[0] === "log"), ya = axisOf(figure.plane[1], steps[1], scale[1] === "log");
    var most = Math.max(xa.log ? 0 : xa.count, ya.log ? 0 : ya.count) || 10, i, n;
    // A square of the grid: smaller where there are many, and larger where there are few, so that a plane of two
    // or three squares is not a tiny one. A power of ten is a wide square, with room for the lines inside it.
    var cell = Math.max(16, Math.min(most < 6 ? 26 + (6 - most) * 6 : 26, 300 / most));
    var cx = xa.log ? Math.max(cell, Math.min(72, 280 / xa.count)) : cell, cy = ya.log ? Math.max(cell, Math.min(72, 280 / ya.count)) : cell;
    var wide = xa.count * cx, high = ya.count * cy;
    function X(x) { return xa.at(plotted(x)) * cx; }
    function Y(y) { return -ya.at(plotted(y)) * cy; }
    var frame = { box: { left: 0, right: wide, top: -high, bottom: 0 }, wide: wide, high: high, count: [xa.count, ya.count],
      place: function (x, y) { return [xa.at(x) * cx, -ya.at(y) * cy]; }, along: xa.at,
      across: xa.back, up: ya.back, drawn: [], taken: [], names: [] };
    for (i = 0; i <= xa.count; i++) {
      d.line("grid", i * cx, 0, i * cx, -high);
      for (n = 2; xa.log && i < xa.count && n <= 9; n++) { d.line("grid fine", (i + Math.log10(n)) * cx, 0, (i + Math.log10(n)) * cx, -high); }
    }
    for (i = 0; i <= ya.count; i++) {
      d.line("grid", 0, -i * cy, wide, -i * cy);
      for (n = 2; ya.log && i < ya.count && n <= 9; n++) { d.line("grid fine", 0, -(i + Math.log10(n)) * cy, wide, -(i + Math.log10(n)) * cy); }
    }
    // What is shaded lies under everything else, and the grid shows through it.
    var edges = [], swept = [];
    (figure.shade || []).forEach(function (region) {
      var shapes = [];
      try {
        if (region.where) {
          var sides = [].concat.apply([], region.where.map(function (one) { return Plot.sides(one); }));
          shapes = tracedRegion(frame, function (x, y) {
            return sides.every(function (side) { var gap = side.gap(x, y); return side.sign === "<" || side.sign === "≤" ? gap <= 0 : gap >= 0; });
          });
          if (region.edges !== false) { sides.forEach(function (side) { edges.push({ relation: side, dashed: side.sign === "<" || side.sign === ">" }); }); }
        } else {
          var above = drawnFn(region.between[0], "x"), below = drawnFn(region.between[1], "x");
          var from = region.from === undefined ? xa.low : Math.max(xa.low, plotted(region.from)), to = region.to === undefined ? xa.high : Math.min(xa.high, plotted(region.to)), upper = [], lower = [];
          // With no from and no to, the region is the one the two graphs close in: from the first place they cross
          // on the plane to the last. Graphs that cross once or never are shaded across the whole plane.
          if (above && below && region.from === undefined && region.to === undefined) {
            var closed = Plot.closed(above, below, xa.low, xa.high);
            if (closed) { from = closed[0]; to = closed[1]; }
          }
          for (n = 0; above && below && n <= 120; n++) {
            var x = from + (to - from) * n / 120, one = above(x), other = below(x);
            if (!isFinite(one) || !isFinite(other)) { continue; }
            one = Math.min(Math.max(one, ya.low), ya.high); other = Math.min(Math.max(other, ya.low), ya.high);
            upper.push(frame.place(x, Math.max(one, other))); lower.push(frame.place(x, Math.min(one, other)));
          }
          if (upper.length > 1) {
            shapes = [thinned(upper, 0.15).concat(thinned(lower, 0.15).reverse())];
            // Its two sides stand where the region is cut off.
            [[upper[0], lower[0]], [upper[upper.length - 1], lower[lower.length - 1]]].forEach(function (side) {
              if (Math.abs(side[0][1] - side[1][1]) > 0.5) { edges.push({ side: side }); }
            });
          }
        }
      } catch (error) { shapes = []; }
      shapes = shapes.filter(function (shape) { return shape.length > 2; });
      if (!shapes.length) { return; }
      swept.push.apply(swept, shapes);
      d.parts.push('<path class="region" d="' + shapes.map(function (shape) { return pathOf([shape]) + " Z"; }).join(" ") + '"/>');
    });
    // What is shaded, turned about a line: its mirror image beyond the line, the rim each end sweeps out, a slice
    // across the line with the disc or the washer it sweeps out, and a strip along the line with its shell.
    var about = /^\s*(?:([xy])-axis|([xy])\s*=\s*(.+?))\s*$/.exec(figure.revolve === undefined ? "" : String(figure.revolve)), line = NaN;
    if (about && swept.length) {
      // level: the line runs across the page. A place is then [along it, away from it].
      var level = about[1] ? about[1] === "x" : about[2] === "y", A = level ? 0 : 1, B = 1 - A;
      try { line = about[1] ? (level ? Y(0) : X(0)) : (level ? Y(about[3]) : X(about[3])); } catch (error) { line = NaN; }
    }
    if (isFinite(line)) {
      var mirrored = function (p) { return level ? [p[0], Math.max(-high, Math.min(0, 2 * line - p[1]))] : [Math.max(0, Math.min(wide, 2 * line - p[0])), p[1]]; };
      var set = function (along, away) { return level ? [along, away] : [away, along]; };
      d.parts.push('<path class="region turned" d="' + swept.map(function (shape) { return pathOf([shape.map(mirrored)]) + " Z"; }).join(" ") + '"/>');
      // Where what is shaded meets a line across the one it turns about (axis A) or along it (axis B): the least and the most.
      var met = function (axis, value) {
        var found = [];
        swept.forEach(function (shape) {
          shape.forEach(function (p, i) {
            var q = shape[(i + 1) % shape.length];
            if (Math.abs(p[axis] - q[axis]) < 1e-9 || (p[axis] - value) * (q[axis] - value) > 1e-9) { return; }
            found.push(p[1 - axis] + (value - p[axis]) / (q[axis] - p[axis]) * (q[1 - axis] - p[1 - axis]));
          });
        });
        return found.length > 1 ? [Math.min.apply(null, found), Math.max.apply(null, found)] : null;
      };
      var oval = function (along, far) {
        if (!(far > 2)) { return; }
        var thin = Math.max(2, Math.min(11, far * 0.22)), at = set(along, line);
        d.parts.push('<ellipse class="rim" cx="' + r(at[0]) + '" cy="' + r(at[1]) + '" rx="' + r(level ? thin : far) + '" ry="' + r(level ? far : thin) + '"/>');
      };
      // The rim of a disc at a place along the line, and the rim of the hole in it where what is shaded stands clear of the line.
      var rims = function (along) {
        var span = met(A, along);
        if (!span) { return null; }
        var far = Math.max(Math.abs(span[0] - line), Math.abs(span[1] - line)), near = (span[0] - line) * (span[1] - line) > 0 ? Math.min(Math.abs(span[0] - line), Math.abs(span[1] - line)) : 0;
        oval(along, far);
        if (far - near > 1.5) { oval(along, near); }
        return span;
      };
      var all = [].concat.apply([], swept).map(function (p) { return p[A]; });
      rims(Math.min.apply(null, all)); rims(Math.max.apply(null, all));
      var slab = function (from, to) {
        var a = set(from[0], from[1]), b = set(to[0], to[1]);
        d.parts.push('<rect class="slab" x="' + r(Math.min(a[0], b[0])) + '" y="' + r(Math.min(a[1], b[1])) + '" width="' + r(Math.abs(a[0] - b[0])) + '" height="' + r(Math.abs(a[1] - b[1])) + '"/>');
      };
      if (figure.slice !== undefined) {
        try {
          var cutAt = level ? X(figure.slice) : Y(figure.slice), across = rims(cutAt);
          if (across) { slab([cutAt - 3, across[0]], [cutAt + 3, across[1]]); slab([cutAt - 3, 2 * line - across[0]], [cutAt + 3, 2 * line - across[1]]); }
        } catch (error) { /* a slice the plane cannot place is left out */ }
      }
      if (figure.shell !== undefined) {
        try {
          var away = level ? Y(figure.shell) : X(figure.shell), run = met(B, away);
          if (run) {
            slab([run[0], away - 3], [run[1], away + 3]); slab([run[0], 2 * line - away - 3], [run[1], 2 * line - away + 3]);
            oval(level ? run[1] : run[0], Math.abs(away - line));
          }
        } catch (error) { /* a strip the plane cannot place is left out */ }
      }
      var end = [set(level ? 0 : -high, line), set(level ? wide : 0, line)];
      d.parts.push('<line class="turn-axis" x1="' + r(end[0][0]) + '" y1="' + r(end[0][1]) + '" x2="' + r(end[1][0]) + '" y2="' + r(end[1][1]) + '"/>');
    }
    // Rectangles under a graph, each as tall as the function is at its left side, its right side or its middle, or
    // trapezoids with a corner on the graph at both sides.
    var slabs = figure.rectangles, height = slabs ? drawnFn(slabs.fn, "x") : null;
    if (slabs && height) {
      var start = plotted(slabs.from), each = (plotted(slabs.to) - start) / slabs.count, where = slabs.at || "left";
      var level = function (y) { return -ya.at(Math.min(Math.max(y, ya.low), ya.high)) * cy; };
      for (n = 0; n < slabs.count; n++) {
        var left = start + n * each, right = left + each;
        var tall = where === "trapezoid" ? [height(left), height(right)] : [height(where === "left" ? left : where === "right" ? right : (left + right) / 2)];
        if (!tall.every(isFinite)) { continue; }
        d.shape("slab", [[xa.at(left) * cx, level(0)], [xa.at(left) * cx, level(tall[0])], [xa.at(right) * cx, level(tall[tall.length - 1])], [xa.at(right) * cx, level(0)]]);
      }
    }
    // Where the axes lie: through 0 when it is on the plane, and along the nearest edge when it is not.
    var ax = xa.zero * cx, ay = -ya.zero * cy;
    var origin = !xa.log && !ya.log && xa.low <= 0 && xa.high >= 0 && ya.low <= 0 && ya.high >= 0;
    d.line("axis", xa.below ? -12 : 0, ay, wide + 12, ay);
    d.line("axis", ax, ya.below ? 12 : 0, ax, -high - 12);
    d.shape("arrow", [[wide + 21, ay], [wide + 11, ay - 5], [wide + 11, ay + 5]]);
    d.shape("arrow", [[ax, -high - 21], [ax - 5, -high - 11], [ax + 5, -high - 11]]);
    if (xa.below) { d.shape("arrow", [[-21, ay], [-11, ay - 5], [-11, ay + 5]]); }
    if (ya.below) { d.shape("arrow", [[ax, 21], [ax - 5, 11], [ax + 5, 11]]); }
    // The numbers along each axis, every one when they fit and every second or third when they would run together.
    // They are placed here and written once the lines and curves are drawn, each a little to one side where a curve
    // would run through it.
    var written = [];
    function numbers(axis, size, along) {
      var labels = [];
      for (var n = 0; n <= axis.count; n++) { labels.push(axis.label(n)); }
      var widest = Math.max.apply(null, labels.map(function (label) { return plainWide(drawn(label)); })) * 6 / 14;
      // On a plane with narrow squares every second line is numbered, up as well as across, so that the numbers by
      // the corner where the axes cross stay apart.
      var every = along ? Math.ceil((2 * widest + 6) / size) : origin && size < 22 ? 2 : 1;
      labels.forEach(function (label, n) {
        var half = plainWide(drawn(label)) * 6 / 14;
        if (!axis.log && origin && n + axis.first === 0) { return; }
        if ((n + axis.first) % every) { return; }
        var x = along ? n * size : ax - 6 - half, y = along ? ay + 12 : -n * size;
        var box = { left: x - half, top: y - 7, right: x + half, bottom: y + 7 };
        written.push({ label: label, x: x, y: y, half: half, box: box, along: along });
        frame.taken.push(box);
      });
      return widest;
    }
    numbers(xa, cx, true);
    var beside = numbers(ya, cy, false);
    // The 0 where the axes cross is left out where another number would touch it.
    var nought = { left: ax - 12, top: ay + 5, right: ax - 4, bottom: ay + 19 };
    // Two numbers touch where they come within a hair across and their digits are level: a digit is lower than its box.
    function touch(a, b) { return meets({ left: a.left, right: a.right, top: a.top + 2, bottom: a.bottom - 2 }, { left: b.left - 1, right: b.right + 1, top: b.top + 2, bottom: b.bottom - 2 }, 0); }
    if (origin && !written.some(function (other) { return touch(other.box, nought); })) {
      written.push({ label: "0", x: ax - 8, y: ay + 12, half: 4, box: nought });
      frame.taken.push(nought);
    }
    var names = figure.axes ? figure.axes.map(say) : ["x", "y"];
    if (names[0].length <= 2) { d.text(names[0], wide + 25 + wideOf(names[0]) / 2, ay); }
    else { d.text(names[0], wide / 2, Math.max(ay, 0) + 36); }
    if (names[1].length <= 2) { d.text(names[1], ax, -high - 31); }
    else { d.turned(names[1], Math.min(ax, 0) - 2 * beside - 22, -high / 2); }
    // The room the ends of the axes take outside the plane, their arrows and their names: a curve's name keeps out of it.
    frame.taken.push({ left: wide, top: ay - 10, right: wide + 44, bottom: ay + 10 }, { left: ax - 12, top: -high - 42, right: ax + 12, bottom: -high });
    if (xa.below) { frame.taken.push({ left: -24, top: ay - 8, right: 0, bottom: ay + 8 }); }
    if (ya.below) { frame.taken.push({ left: ax - 8, top: 0, right: ax + 8, bottom: 24 }); }
    // A field of slopes: a short mark at each crossing of the grid, as steep as the expression makes it there.
    var slope = figure.slope_field === undefined ? null : (function () { try { return Plot.fn(String(figure.slope_field), ["x", "y"], /^\s*(?:dy\s*\/\s*dx|y')\s*=/); } catch (error) { return null; } })();
    if (slope) {
      var marks = [], reach = Math.min(cx, cy) * 0.32;
      for (i = 0; i <= xa.count; i++) {
        for (n = 0; n <= ya.count; n++) {
          var steep = slope(xa.back(i), ya.back(n));
          if (steep !== steep) { continue; }
          // How steep it looks: a square of the grid may count more one way than the other.
          var rise = isFinite(steep) ? steep * (xa.back(1) - xa.back(0)) / (ya.back(1) - ya.back(0)) * cy / cx : Infinity;
          var ux = isFinite(rise) ? 1 / Math.sqrt(1 + rise * rise) : 0, uy = isFinite(rise) ? rise * ux : 1;
          marks.push("M " + r(i * cx - reach * ux) + " " + r(-n * cy + reach * uy) + " L " + r(i * cx + reach * ux) + " " + r(-n * cy - reach * uy));
        }
      }
      if (marks.length) { d.parts.push('<path class="slope" d="' + marks.join(" ") + '"/>'); }
    }
    // The axes are drawn too: a name keeps clear of them.
    frame.drawn.push([[0, ay], [wide, ay]], [[ax, 0], [ax, -high]]);
    function head(css, tip, ux, uy) {
      d.shape(css, [tip, [tip[0] - 10 * ux - 4.5 * uy, tip[1] - 10 * uy + 4.5 * ux], [tip[0] - 10 * ux + 4.5 * uy, tip[1] - 10 * uy - 4.5 * ux]]);
    }
    function dot(kind, x, y) { if (kind) { d.circle(kind === "open" ? "point open" : "point", x, y, 4); } }
    (figure.segments || []).forEach(function (row) {
      var how = drawnHow(row, 4, say), a = [X(row[0]), Y(row[1])], b = [X(row[2]), Y(row[3])];
      var far = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / far, uy = (b[1] - a[1]) / far;
      // An arrow's line stops inside its head, so the head ends in a point.
      d.line("stroke" + (how.dashed ? " dashed" : ""), a[0], a[1], how.arrow ? b[0] - 6 * ux : b[0], how.arrow ? b[1] - 6 * uy : b[1]);
      if (how.arrow) { head("arrow", b, ux, uy); }
      dot(how.ends[0], a[0], a[1]);
      dot(how.ends[1], b[0], b[1]);
      frame.drawn.push([a, b]);
      if (how.name) { frame.names.push([[[a, b]], how.name]); }
    });
    // Where a line from p along (ux, uy) meets the edges of the plane: how far back it enters, and how far on it leaves.
    function throughPlane(p, ux, uy) {
      var enter = -Infinity, leave = Infinity;
      [[ux, p[0], 0, wide], [uy, p[1], -high, 0]].forEach(function (side) {
        if (!side[0]) { return; }
        var t1 = (side[2] - side[1]) / side[0], t2 = (side[3] - side[1]) / side[0];
        enter = Math.max(enter, Math.min(t1, t2)); leave = Math.min(leave, Math.max(t1, t2));
      });
      return [enter, leave];
    }
    (figure.rays || []).forEach(function (row) {
      var how = drawnHow(row, 4, say), a = [X(row[0]), Y(row[1])], to = [X(row[2]), Y(row[3])];
      var far = Math.hypot(to[0] - a[0], to[1] - a[1]) || 1, ux = (to[0] - a[0]) / far, uy = (to[1] - a[1]) / far, leave = throughPlane(a, ux, uy)[1];
      if (!(leave > 0)) { return; }
      var b = [a[0] + leave * ux, a[1] + leave * uy];
      d.line("graph" + (how.dashed ? " dashed" : ""), a[0], a[1], b[0], b[1]);
      head("arrow graph-head", b, ux, uy);
      dot(how.ends[0], a[0], a[1]);
      frame.drawn.push([a, b]);
      if (how.name) { frame.names.push([[[a, b]], how.name]); }
    });
    (figure.lines || []).forEach(function (row) {
      // The part of the whole line that lies on the plane: from where it enters to where it leaves.
      var how = drawnHow(row, 4, say), p = [X(row[0]), Y(row[1])], q = [X(row[2]), Y(row[3])];
      var long = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, ux = (q[0] - p[0]) / long, uy = (q[1] - p[1]) / long, ends = throughPlane(p, ux, uy);
      if (!(ends[0] < ends[1])) { return; }
      var a = [p[0] + ends[0] * ux, p[1] + ends[0] * uy], b = [p[0] + ends[1] * ux, p[1] + ends[1] * uy];
      d.line("graph" + (how.dashed ? " dashed" : ""), a[0], a[1], b[0], b[1]);
      head("arrow graph-head", b, ux, uy);
      head("arrow graph-head", a, -ux, -uy);
      frame.drawn.push([a, b]);
      if (how.name) { frame.names.push([[[a, b]], how.name]); }
    });
    // The edges of what is shaded: a line of its own kind where the inequality leaves its edge out.
    edges.forEach(function (edge) {
      if (edge.side) { d.line("stroke", edge.side[0][0], edge.side[0][1], edge.side[1][0], edge.side[1][1]); return; }
      var pieces = [];
      tracedZero(frame, edge.relation.gap).forEach(function (piece) { boxed(piece, frame.box).forEach(function (part) { pieces.push(thinned(part, 0.1)); }); });
      pieces.forEach(function (piece) { frame.drawn.push(piece); });
      if (pieces.length) { d.parts.push('<path class="graph' + (edge.dashed ? " dashed" : "") + '" d="' + pathOf(pieces) + '"/>'); }
    });
    (figure.curves || []).forEach(function (curve) { drawCurve(d, frame, curve, say); });
    // The cell about each point: every place on the plane that is nearer that point than any other. A cell is the
    // plane cut down, for each other point, to the side of the line half way between the two.
    if (figure.cells === true) {
      var sites = [];
      (figure.points || []).forEach(function (point) { try { sites.push([plotted(point[0]), plotted(point[1])]); } catch (error) { /* a point that cannot be placed has no cell */ } });
      sites.forEach(function (site, s) {
        var cell = [[xa.low, ya.low], [xa.high, ya.low], [xa.high, ya.high], [xa.low, ya.high]];
        sites.forEach(function (other, o) {
          if (o === s || (other[0] === site[0] && other[1] === site[1])) { return; }
          var kept = [], nearer = function (p) { return (p[0] - other[0]) * (p[0] - other[0]) + (p[1] - other[1]) * (p[1] - other[1]) - (p[0] - site[0]) * (p[0] - site[0]) - (p[1] - site[1]) * (p[1] - site[1]); };
          cell.forEach(function (from, k) {
            var to = cell[(k + 1) % cell.length], one = nearer(from), two = nearer(to);
            if (one >= 0) { kept.push(from); }
            if ((one > 0 && two < 0) || (one < 0 && two > 0)) { var t = one / (one - two); kept.push([from[0] + t * (to[0] - from[0]), from[1] + t * (to[1] - from[1])]); }
          });
          cell = kept;
        });
        if (cell.length > 2) { d.parts.push('<polygon class="cell" points="' + cell.map(function (p) { return r(X(p[0])) + "," + r(Y(p[1])); }).join(" ") + '"/>'); }
      });
    }
    // The numbers of the axes, over the grid and the curves. One that a line or a curve runs through steps aside.
    written.forEach(function (one) {
      var runs = frame.drawn.slice(2), best = null, side = (one.half + 2) * (one.x < ax ? -1 : 1);
      // Away from the other axis first, where a closed curve leaves room.
      (one.along ? [[0, 0], [side, 0], [-side, 0], [0, -24]] : [[0, 0], [0, -9], [0, 9], [2 * one.half + 12, 0]]).forEach(function (off, n) {
        var box = { left: one.box.left + off[0], top: one.box.top + off[1], right: one.box.right + off[0], bottom: one.box.bottom + off[1] }, cost = n * 0.1;
        var inner = { left: box.left - 1, top: box.top + 2, right: box.right + 1, bottom: box.bottom - 2 };
        runs.forEach(function (run) { if (boxed(run, inner).length) { cost += 2; } });
        written.forEach(function (other) { if (other !== one && touch(box, other.box)) { cost += 4; } });
        if (!best || cost < best.cost) { best = { off: off, box: box, cost: cost }; }
      });
      one.box.left = best.box.left; one.box.right = best.box.right; one.box.top = best.box.top; one.box.bottom = best.box.bottom;
      d.small(one.label, one.x + best.off[0], one.y + best.off[1]);
    });
    var many = (figure.points || []).length > 24, toName = [];
    (figure.points || []).forEach(function (point) {
      var how = drawnHow(point, 2, say), x = X(point[0]), y = Y(point[1]);
      d.circle(how.ends[0] === "open" ? "point open" : "point", x, y, many ? 3 : 4);
      frame.taken.push({ left: x - 5, top: y - 5, right: x + 5, bottom: y + 5 });
      if (how.name === "") { return; }
      toName.push({ name: how.name, x: x, y: y });
    });
    // The points' own names after every point is set down, each above and to the right of its point, or on another side
    // where that would cover a number, a point, a line or a curve.
    toName.forEach(function (one) {
      var half = wideOf(drawn(one.name)) / 2, best = null;
      [[8 + half, -12], [-8 - half, -12], [8 + half, 13], [-8 - half, 13], [0, -17], [0, 18], [11 + half, 0], [-11 - half, 0]].forEach(function (off, n) {
        var x = one.x + off[0], y = one.y + off[1], box = { left: x - half, top: y - 9, right: x + half, bottom: y + 9 }, cost = n * 0.01;
        frame.taken.forEach(function (other) { if (meets(box, other, 0)) { cost += 4; } });
        var inner = { left: box.left + 1, top: box.top + 2, right: box.right - 1, bottom: box.bottom - 2 };
        frame.drawn.forEach(function (run) { if (boxed(run, inner).length) { cost += 2; } });
        if (!best || cost < best.cost) { best = { x: x, y: y, box: box, cost: cost }; }
      });
      d.text(one.name, best.x, best.y);
      frame.taken.push(best.box);
    });
    // The names of lines and curves last, each where it is clear of what is drawn and written.
    frame.names.forEach(function (one) { nameBeside(d, frame, one[0], one[1]); });
    return d.done("plane", "x " + xa.label(0) + " – " + xa.label(xa.count) + ", y " + ya.label(0) + " – " + ya.label(ya.count) + planeSaid(figure, say));
  }

  // A polar grid: {polar: 5, step, spokes, angles, points, curves}. Rings out to the number given, one for every
  // step, and spokes from the middle, twelve of them unless spokes says otherwise, with its angle written at the end
  // of each: in radians, in degrees, or not at all. A point is [r, angle] and then what a point of a plane takes,
  // and a curve is {r: "2 + 2 cos(θ)"} with what a curve of a plane takes.
  function polar(figure, rich, say) {
    var d = new Drawing(say.marked), byVal = figure.step === undefined ? 1 : figure.step, far = Plot.number(figure.polar), by = Plot.number(byVal);
    var rings = Math.round(far.at / by.at), reach = Math.max(104, Math.min(150, rings * 28)), unit = reach / far.at;
    var spokes = figure.spokes || 12, how = figure.angles || "radians", n;
    for (n = 1; n <= rings; n++) { d.circle("grid", 0, 0, n * reach / rings); }
    for (n = 0; n < spokes; n++) {
      var angle = 2 * Math.PI * n / spokes, cos = Math.cos(angle), sin = Math.sin(angle);
      d.line("grid", 0, 0, reach * cos, -reach * sin);
      if (how === "none") { continue; }
      var label = how === "degrees" ? Plot.ratioLabel(360, n, spokes, false) + "°" : Plot.ratioLabel("2π", n, spokes, false);
      var half = plainWide(drawn(label)) * 6 / 14;
      d.small(label, (reach + 9 + half) * cos + (n === 0 ? 14 : 0), -(reach + 14) * sin);
    }
    // The polar axis, with what each ring counts written along it.
    d.line("axis", 0, 0, reach + 12, 0);
    d.shape("arrow", [[reach + 21, 0], [reach + 11, -5], [reach + 11, 5]]);
    var decimal = far.decimal || by.decimal, every = Math.ceil(22 / (reach / rings));
    for (n = 1; n <= rings; n++) {
      if (n % every === 0) { d.small(Plot.stepLabel(0, byVal, n, decimal), n * reach / rings, 11); }
    }
    var frame = { box: { left: -reach, right: reach, top: -reach, bottom: reach }, wide: 2 * reach, high: 2 * reach, count: [1, 1],
      place: function (x, y) { return [x * unit, -y * unit]; }, drawn: [[[-reach, 0], [reach, 0]]], taken: [], names: [] };
    (figure.curves || []).forEach(function (curve) { drawCurve(d, frame, curve, say); });
    (figure.points || []).forEach(function (point) {
      var look = drawnHow(point, 2, say), r0 = plotted(point[0]), at = Plot.angle(point[1]).at, x = r0 * Math.cos(at) * unit, y = -r0 * Math.sin(at) * unit;
      d.circle(look.ends[0] === "open" ? "point open" : "point", x, y, 4);
      if (look.name !== "") { d.text(look.name, x + 8 + wideOf(drawn(look.name)) / 2, y - 12); }
    });
    frame.names.forEach(function (one) { nameBeside(d, frame, one[0], one[1]); });
    return d.done("polar", "r 0 – " + Plot.label(figure.polar, decimal));
  }

  // A unit circle: {unit_circle: "150°", coordinates, triangle, name}, or with a list of angles. The circle of
  // radius 1 on its axes, and for each angle its side from the middle to the circle and a dot where it ends. One
  // angle is shown turned from the x axis, with its size on the arc; triangle drops the line from its point to the
  // x axis. coordinates writes each point's two numbers, worked out exactly: (-√3/2, 1/2) at 150°.
  function unitCircle(figure, rich, say) {
    var d = new Drawing(say.marked), angles = [].concat(figure.unit_circle).map(function (angle) { return Plot.unit(angle); });
    var one = angles.length === 1, reach = one ? 92 : 118, name = say(figure.name);
    d.line("axis", -reach - 16, 0, reach + 16, 0);
    d.line("axis", 0, reach + 16, 0, -reach - 16);
    d.shape("arrow", [[reach + 25, 0], [reach + 15, -5], [reach + 15, 5]]);
    d.shape("arrow", [[-reach - 25, 0], [-reach - 15, -5], [-reach - 15, 5]]);
    d.shape("arrow", [[0, -reach - 25], [-5, -reach - 15], [5, -reach - 15]]);
    d.shape("arrow", [[0, reach + 25], [-5, reach + 15], [5, reach + 15]]);
    d.text("x", reach + 34, 0);
    d.text("y", 0, -reach - 35);
    d.circle("stroke", 0, 0, reach);
    // 1 and -1 where the circle meets the axes, each set a little aside so the circle does not run through it.
    [[1, 0, "1", 9, 11], [-1, 0, "-1", -11, 11], [0, 1, "1", -9, -9], [0, -1, "-1", -11, 10]].forEach(function (mark) {
      var on = angles.some(function (angle) { return Math.abs(angle.x - mark[0]) < 0.2 && Math.abs(angle.y - mark[1]) < 0.2; });
      if (!on) { d.small(mark[2], mark[0] * reach + mark[3], -mark[1] * reach + mark[4]); }
    });
    angles.forEach(function (angle) {
      var x = angle.x * reach, y = -angle.y * reach;
      d.line(one ? "graph" : "rule", 0, 0, x, y);
      if (one && figure.triangle && Math.abs(angle.x) > 0.02 && Math.abs(angle.y) > 0.02) {
        d.line("stroke dashed", x, y, x, 0);
        var sx = angle.x > 0 ? -1 : 1, sy = angle.y > 0 ? -1 : 1;
        d.parts.push('<path class="corner" d="M ' + r(x + sx * 8) + " 0 L " + r(x + sx * 8) + " " + r(sy * 8) + " L " + r(x) + " " + r(sy * 8) + '"/>');
      }
      if (one) {
        // The turn from the x axis, drawn the way it turns, once round at most, with its size beside it.
        var turned = angle.at % (2 * Math.PI), sweep = turned === 0 && angle.at !== 0 ? 2 * Math.PI : turned, steps = Math.max(2, Math.ceil(Math.abs(sweep) / 0.12)), arc = [];
        for (var k = 0; k <= steps; k++) { arc.push([22 * Math.cos(sweep * k / steps), -22 * Math.sin(sweep * k / steps)]); }
        if (Math.abs(sweep) > 0.01) { d.parts.push('<path class="arc" d="' + pathOf([arc]) + '"/>'); }
        // Its size is written beside the arc: half way round it, or a little to one side of that where an axis or
        // the angle's own side would run through the number.
        var wide = plainWide(drawn(angle.label)) * 6 / 14, spot = null;
        [0, -0.3, 0.3, -0.6, 0.6, -0.9, 0.9, -1.2, 1.2].some(function (aside) {
          var way = sweep / 2 + aside, cx = (30 + wide) * Math.cos(way), cy = -36 * Math.sin(way);
          var onSide = Math.abs(cx * Math.sin(angle.at) + cy * Math.cos(angle.at)) < 11 && cx * Math.cos(angle.at) - cy * Math.sin(angle.at) > 0;
          spot = spot || [cx, cy];
          if (Math.abs(cy) < 10 || Math.abs(cx) < wide + 3 || onSide) { return false; }
          spot = [cx, cy];
          return true;
        });
        d.small(angle.label, spot[0], spot[1]);
      }
      d.circle("point", x, y, 4);
      var words = one ? (name || "") + (figure.coordinates ? (name ? " " : "") + "(" + angle.cos + ", " + angle.sin + ")" : "") :
        angle.label + (figure.coordinates ? "  (" + angle.cos + ", " + angle.sin + ")" : "");
      if (!words) { return; }
      // Outside the circle, on the side its point is on: the words begin at the point on the right, and end at it on the left.
      // A point on an axis has its words to one side of the axis, clear of its arrow.
      var half = wideOf(drawn(words)) / 2, side = angle.x > 0.2 ? 1 : angle.x < -0.2 ? -1 : 0, onAxis = Math.abs(angle.y) < 0.02 || Math.abs(angle.x) < 0.02;
      if (onAxis) { d.text(words, x + (side || 1) * (12 + half), y + (Math.abs(angle.y) < 0.02 ? -15 : angle.y > 0 ? -4 : 4)); }
      else { d.text(words, x + side * (10 + half) + (side ? 0 : angle.x * 30), y - angle.y * 16); }
    });
    return d.done("unit_circle", angles.map(function (angle) { return angle.label; }).join(", "));
  }

  // A normal curve: {normal_curve: [mean, standard deviation], shade, labels, title}. The bell over a line marked at
  // the mean and at one, two and three standard deviations each way, with the number each stands for, or with z
  // from -3 to 3. A region of shade is [from, to] with a label if it has one, and is filled under the curve; "-inf"
  // and "inf" are the two tails.
  function normalCurve(figure, rich, say) {
    var d = new Drawing(say.marked), mean = Plot.number(figure.normal_curve[0]), sd = Plot.number(figure.normal_curve[1]);
    var unit = 46, tall = 112, far = 3.6, decimal = mean.decimal || sd.decimal, k;
    function Z(value) { return value === "-inf" ? -far : value === "inf" ? far : Math.max(-far, Math.min(far, (plotted(value) - mean.at) / sd.at)); }
    function high(z) { return -tall * Math.exp(-z * z / 2); }
    (figure.shade || []).forEach(function (region) {
      var from = Z(region[0]), to = Z(region[1]), shape = [[from * unit, 0]], steps = Math.max(2, Math.ceil((to - from) * 14));
      for (k = 0; k <= steps; k++) { var z = from + (to - from) * k / steps; shape.push([z * unit, high(z)]); }
      shape.push([to * unit, 0]);
      d.parts.push('<path class="region" d="' + pathOf([shape]) + ' Z"/>');
      [[region[0], from], [region[1], to]].forEach(function (end) {
        if (end[0] === "-inf" || end[0] === "inf") { return; }
        d.line("stroke", end[1] * unit, 0, end[1] * unit, high(end[1]));
        // An end that is not at a mark of the line is written under it, a line lower than the marks are.
        if (Math.abs(end[1] - Math.round(end[1])) > 1e-9 && figure.labels !== "z") { d.small(Plot.label(end[0], /\./.test(String(end[0]))), end[1] * unit, 30); }
      });
      var words = say(region[2]);
      if (words) {
        // Its label stands over it: over the curve where the region is under the middle, and beside the curve in a tail.
        var middle = (Math.max(from, -3.2) + Math.min(to, 3.2)) / 2, lean = middle > 0.3 ? 1 : middle < -0.3 ? -1 : 0;
        d.text(words, middle * unit + lean * (wideOf(drawn(words)) / 2 + 4), lean ? high(middle) - 10 : -tall - 14);
      }
    });
    var curve = [];
    for (k = -72; k <= 72; k++) { curve.push([k / 20 * unit, high(k / 20)]); }
    d.parts.push('<path class="graph" d="' + pathOf([thinned(curve, 0.1)]) + '"/>');
    d.room(-far * unit, -tall).room(far * unit, 0);
    d.line("axis", -far * unit - 8, 0, far * unit + 8, 0);
    d.shape("arrow", [[far * unit + 17, 0], [far * unit + 7, -5], [far * unit + 7, 5]]);
    d.shape("arrow", [[-far * unit - 17, 0], [-far * unit - 7, -5], [-far * unit - 7, 5]]);
    for (k = -3; k <= 3; k++) {
      d.line("tick", k * unit, -5, k * unit, 5);
      d.small(figure.labels === "z" ? String(k) : Plot.stepLabel(figure.normal_curve[0], figure.normal_curve[1], k, decimal), k * unit, 16);
    }
    var title = say(figure.title);
    if (title) { d.text(title, 0, -tall - 22); }
    return d.done("normal_curve", (title ? title + ": " : "") + Plot.label(figure.normal_curve[0], decimal) + ", " + Plot.label(figure.normal_curve[1], decimal));
  }

  // A sign chart: {sign_chart: "3x^2 - 6x - 9", at: [-1, 3], name, from, to, signs, arrows}. A number line cut at
  // the numbers given, with the sign of the expression over each stretch. The kit works the signs out, so the
  // chart cannot show a wrong one. At each number, 0 is written where the expression is zero, and a hollow dot
  // stands where it has no value. signs: false leaves the signs for the student, and arrows adds, under each
  // stretch, whether a function with this derivative rises or falls there.
  function signChart(figure, rich, say) {
    var d = new Drawing(say.marked), chart;
    // An expression the kit cannot read leaves a bare line: the answer check says what is wrong with it.
    try { chart = Plot.signs(String(figure.sign_chart), [].concat(figure.at === undefined ? [] : figure.at), figure.from, figure.to); }
    catch (error) { chart = { signs: [""], marks: [], ends: [null, null] }; }
    var count = chart.signs.length, wide = Math.max(70, Math.min(96, 420 / count)), long = count * wide, shown = figure.signs !== false, name = say(figure.name), n;
    d.line("axis", chart.ends[0] ? 0 : -14, 0, chart.ends[1] ? long : long + 14, 0);
    if (!chart.ends[0]) { d.shape("arrow", [[-23, 0], [-13, -5], [-13, 5]]); }
    if (!chart.ends[1]) { d.shape("arrow", [[long + 23, 0], [long + 13, -5], [long + 13, 5]]); }
    chart.ends.forEach(function (end, at) {
      if (!end) { return; }
      d.line("tick major", at * long, -8, at * long, 8);
      d.text(end.label, at * long, 14 + halfOf(end.label));
    });
    chart.marks.forEach(function (mark, at) {
      var x = (at + 1) * wide;
      if (mark.is === "none") { d.circle("point open", x, 0, 4); } else { d.line("tick major", x, -8, x, 8); }
      d.text(mark.label, x, 14 + halfOf(mark.label));
      if (shown && mark.is === "0") { d.small("0", x, -18); }
    });
    for (n = 0; shown && n < count; n++) {
      var x = (n + 0.5) * wide, sign = chart.signs[n];
      if (!sign) { continue; }
      d.room(x - 10, -42).room(x + 10, -8);   // a sign is set in large type, and the room is the type's own
      d.parts.push('<text class="sign" x="' + r(x) + '" y="' + r(-15) + '">' + (sign === "+" ? "+" : "−") + "</text>");
      if (!figure.arrows) { continue; }
      // Rising where the sign is +, falling where it is −.
      var up = sign === "+" ? 1 : -1, a = [x - 15, 58 + 9 * up], b = [x + 15, 58 - 9 * up], far = Math.hypot(30, 18), ux = 30 / far, uy = -18 * up / far;
      d.line("stroke", a[0], a[1], b[0] - 5 * ux, b[1] - 5 * uy);
      d.shape("arrow", [b, [b[0] - 10 * ux - 4.5 * uy, b[1] - 10 * uy + 4.5 * ux], [b[0] - 10 * ux + 4.5 * uy, b[1] - 10 * uy - 4.5 * ux]]);
    }
    if (name) { d.text(name, -32, -22, true); }
    return d.done("sign_chart", (name ? name + ": " : "") + chart.marks.map(function (mark) { return mark.label; }).join(", "));
  }

  // A line graph: {line_graph: [[name, number], ...], step, top, from, title, axes, legend}. A dot over each name, as
  // high as its number on the scale, and a line from each dot to the next. Two or three numbers to a name draw
  // two or three lines, told apart by their dots, with a legend. from starts the scale above 0, and the break in
  // the scale is marked.
  function lineGraph(figure, rich, say) {
    var d = new Drawing(say.marked), rows = figure.line_graph, many = rows[0].length - 1, i;
    var values = rows.map(function (row) { return row.slice(1).map(function (value) { return value === "" ? null : plotted(value); }); });
    var all = [].concat.apply([], values).filter(function (value) { return value !== null; });
    var step = plotted(figure.step === undefined ? 1 : figure.step), from = plotted(figure.from === undefined ? 0 : figure.from);
    var top = figure.top === undefined ? from + Math.max(1, Math.ceil((Math.max.apply(null, all.concat(from)) - from) / step - 1e-9)) * step : plotted(figure.top);
    var lines = Math.round((top - from) / step), rise = Math.max(14, Math.min(26, 200 / lines)), high = lines * rise;
    var names = rows.map(function (row) { return say(row[0]); });
    var slot = Math.max.apply(null, [34].concat(names.map(function (name) { return wideOf(drawn(name)) + 12; }))), wide = rows.length * slot;
    var fromVal = figure.from === undefined ? 0 : figure.from, stepVal = figure.step === undefined ? 1 : figure.step;
    var exact = { from: Plot.number(fromVal), step: Plot.number(stepVal) };
    var decimal = exact.from.decimal || exact.step.decimal, widest = 0;
    for (i = 0; i <= lines; i++) {
      if (i) { d.line("grid", 0, -i * rise, wide, -i * rise); }
      var label = Plot.stepLabel(fromVal, stepVal, i, decimal);
      widest = Math.max(widest, wideOf(label));
      d.text(label, -8, -i * rise, true);
    }
    names.forEach(function (name, n) {
      d.line("grid", n * slot + slot / 2, 0, n * slot + slot / 2, -high);
      if (name !== "") { d.text(name, n * slot + slot / 2, 16); }
    });
    d.line("axis", 0, 0, wide, 0);
    d.line("axis", 0, 0, 0, -high);
    if (from !== 0) { scaleBreak(d, false, 0, 0); }
    for (var k = 0; k < many; k++) {
      var run = [], runs = [];
      values.forEach(function (row, n) {
        if (row[k] === null) { if (run.length > 1) { runs.push(run); } run = []; return; }
        run.push([n * slot + slot / 2, -(row[k] - from) / step * rise]);
      });
      if (run.length > 1) { runs.push(run); }
      if (runs.length) { d.parts.push('<path class="graph' + (k === 1 ? " dashed" : k === 2 ? " dotted" : "") + '" d="' + pathOf(runs) + '"/>'); }
      values.forEach(function (row, n) {
        if (row[k] !== null) { seriesDot(d, k, n * slot + slot / 2, -(row[k] - from) / step * rise); }
      });
    }
    var title = say(figure.title), axes = (figure.axes || []).map(say), legend = (figure.legend || []).map(say);
    if (title) { d.text(title, wide / 2, -high - 20); }
    if (axes[0]) { d.text(axes[0], wide / 2, 38); }
    if (axes[1]) { d.turned(axes[1], -8 - widest - 16, -high / 2); }
    legend.forEach(function (name, k) {
      var y = -high + 10 + k * 20;
      d.parts.push('<path class="graph' + (k === 1 ? " dashed" : k === 2 ? " dotted" : "") + '" d="M ' + r(wide + 14) + " " + r(y) + " L " + r(wide + 40) + " " + r(y) + '"/>');
      seriesDot(d, k, wide + 27, y);
      d.text(name, wide + 48 + wideOf(drawn(name)) / 2, y);
    });
    var said = rows.map(function (row, n) { return (names[n] ? names[n] + " " : "") + row.slice(1).join(" and "); }).join(", ");
    return d.done("line_graph", (title ? title + ": " : "") + (legend.length ? legend.join(" and ") + ": " : "") + said);
  }
  // The dot of one line of a line graph: a filled dot for the first line, a hollow one for the second and a square
  // for the third, so that the lines are told apart with no colour.
  function seriesDot(d, k, x, y) {
    if (k === 2) { d.rect("point", x - 3.5, y - 3.5, 7, 7); } else { d.circle(k === 1 ? "point open" : "point", x, y, 4); }
  }
  // The mark on a scale that does not start at 0: a zigzag across the scale's own axis, just above where it begins.
  // flat: the scale runs across, as on a bar graph on its side.
  function scaleBreak(d, flat, x, y) {
    var zig = [[0, -3], [-5, -5.5], [5, -9.5], [0, -12]];
    d.parts.push('<path class="gap" d="' + pathOf([zig.map(function (p) { return flat ? [x - p[1], y + p[0]] : [x + p[0], y + p[1]]; })]) + '"/>');
  }

  // Three axes in space: {space: [x, y, z], step, points, segments}. The x axis comes towards the reader, y runs to
  // the right and z up, each as far as its number. A point is [x, y, z] and then what a point of a plane takes, and
  // is found by the dashed lines from it to the floor and from there to the x and y axes. A segment is
  // [x1, y1, z1, x2, y2, z2] and then what a segment of a plane takes: an arrow is a vector.
  function space(figure, rich, say) {
    var d = new Drawing(say.marked), reach = figure.space.map(plotted), step = plotted(figure.step === undefined ? 1 : figure.step);
    var unit = Math.max(14, Math.min(30, 150 / Math.max.apply(null, reach.map(function (far) { return far / step; })))) / step;
    // Towards the reader is drawn down and to the left, at half its length.
    function at(x, y, z) { return [(plotted(y) - plotted(x) * 0.5 * Math.SQRT1_2) * unit, (-plotted(z) + plotted(x) * 0.5 * Math.SQRT1_2) * unit]; }
    var listed = (figure.points || []).map(function (point) { return point.slice(0, 3); }).concat([].concat.apply([], (figure.segments || []).map(function (row) { return [row.slice(0, 3), row.slice(3, 6)]; })));
    ["x", "y", "z"].forEach(function (name, axis) {
      function along(far) { var p = [0, 0, 0]; p[axis] = far; return at(p[0], p[1], p[2]); }
      var end = along(reach[axis] + step * 0.6), far = Math.hypot(end[0], end[1]), ux = end[0] / far, uy = end[1] / far;
      // An axis runs back past 0, dashed, where something drawn lies on that side.
      var least = Math.min.apply(null, [0].concat(listed.map(function (p) { return plotted(p[axis]); })));
      if (least < 0) { var back = along(Math.floor(least / step) * step); d.line("stroke dashed", 0, 0, back[0], back[1]); }
      d.line("axis", 0, 0, end[0], end[1]);
      d.shape("arrow", [[end[0] + 9 * ux, end[1] + 9 * uy], [end[0] - ux - 5 * uy, end[1] - uy + 5 * ux], [end[0] - ux + 5 * uy, end[1] - uy - 5 * ux]]);
      d.text(name, end[0] + 22 * ux, end[1] + 22 * uy);
      for (var n = 1; n * step <= reach[axis] + 1e-9; n++) {
        var p = along(n * step);
        d.line("tick", p[0] + 3 * uy, p[1] - 3 * ux, p[0] - 3 * uy, p[1] + 3 * ux);
        d.small(Plot.stepLabel(0, figure.step === undefined ? 1 : figure.step, n, false), p[0] + (axis === 2 ? -11 : axis === 1 ? 0 : -9), p[1] + (axis === 2 ? 0 : axis === 1 ? 12 : -8));
      }
    });
    (figure.segments || []).forEach(function (row) {
      var how = drawnHow(row, 6, say), a = at(row[0], row[1], row[2]), b = at(row[3], row[4], row[5]);
      var far = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / far, uy = (b[1] - a[1]) / far;
      d.line("graph" + (how.dashed ? " dashed" : ""), a[0], a[1], how.arrow ? b[0] - 6 * ux : b[0], how.arrow ? b[1] - 6 * uy : b[1]);
      if (how.arrow) { d.shape("arrow graph-head", [b, [b[0] - 10 * ux - 4.5 * uy, b[1] - 10 * uy + 4.5 * ux], [b[0] - 10 * ux + 4.5 * uy, b[1] - 10 * uy - 4.5 * ux]]); }
      if (how.name) { d.text(how.name, (a[0] + b[0]) / 2 - uy * 12, (a[1] + b[1]) / 2 + ux * 12 - 2); }
    });
    (figure.points || []).forEach(function (point) {
      var how = drawnHow(point, 3, say), p = at(point[0], point[1], point[2]), foot = at(point[0], point[1], 0);
      // Down to the floor, and from there straight to the x axis and to the y axis.
      // A point over an axis, or on one, needs no lines across the floor.
      if (plotted(point[2]) !== 0) { d.line("hidden", p[0], p[1], foot[0], foot[1]); }
      if (plotted(point[0]) !== 0 && plotted(point[1]) !== 0) {
        var onX = at(point[0], 0, 0), onY = at(0, point[1], 0);
        d.line("hidden", foot[0], foot[1], onX[0], onX[1]);
        d.line("hidden", foot[0], foot[1], onY[0], onY[1]);
      }
      d.circle(how.ends[0] === "open" ? "point open" : "point", p[0], p[1], 4);
      if (how.name !== "") { d.text(how.name, p[0] + 8 + wideOf(drawn(how.name)) / 2, p[1] - 12); }
    });
    return d.done("space", "x 0 – " + figure.space[0] + ", y 0 – " + figure.space[1] + ", z 0 – " + figure.space[2]);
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
    return d.done("number_chart", from + " – " + to + missing.slice().sort(function (a, b) { return a - b; }).map(function (n) {
      return "; " + [n - 1, n, n + 1].filter(function (m) { return m >= from && m <= to; }).map(function (m) { return missing.indexOf(m) >= 0 ? "?" : String(m); }).join(", ");
    }).join(""));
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
    // The first five solids are drawn here as they have always been. Every other, and one of these with something
    // added to it, is drawn by solidMore.
    if (figure.solid === "slices") { return slicedSolid(figure, rich, say); }
    if (!plainSolid(figure)) { return solidMore(figure, rich, say); }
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

  // ---- More solids, and what is added to a solid ----
  // Every solid is seen from the front, a little above and to the right. A point of one is [across, up, back], and
  // going back by one unit moves it SLOPE on the page.
  var SLOPE = [0.433, 0.25];
  // A measure of a solid as a number, or null where it is "?" or a letter: that one is drawn at a middling size.
  function sized(value) {
    if (typeof value === "number") { return isFinite(value) && value > 0 ? value : null; }
    try { var n = number(value); return isFinite(n) && n > 0 ? n : null; } catch (error) { return null; }
  }
  // A solid with flat faces that bulges nowhere inward, by its corners and its faces, each face its corners in turn.
  // A face turned to the reader is filled and its edges are plain. An edge only hidden faces meet at is dashed.
  // at: where a corner goes on the page. Returns the faces that are seen.
  function hull(d, corners, faces, at) {
    var middle = [0, 0, 0], edges = {}, seen = [];
    corners.forEach(function (c) { middle = [middle[0] + c[0] / corners.length, middle[1] + c[1] / corners.length, middle[2] + c[2] / corners.length]; });
    faces.forEach(function (face, f) {
      var n = [0, 0, 0], centre = [0, 0, 0];
      face.forEach(function (i, k) {
        var a = corners[i], b = corners[face[(k + 1) % face.length]];
        n = [n[0] + (a[1] - b[1]) * (a[2] + b[2]), n[1] + (a[2] - b[2]) * (a[0] + b[0]), n[2] + (a[0] - b[0]) * (a[1] + b[1])];
        centre = [centre[0] + a[0] / face.length, centre[1] + a[1] / face.length, centre[2] + a[2] / face.length];
      });
      // Outward is away from the middle of the solid, whichever way round the face was given.
      if ((centre[0] - middle[0]) * n[0] + (centre[1] - middle[1]) * n[1] + (centre[2] - middle[2]) * n[2] < 0) { n = [-n[0], -n[1], -n[2]]; }
      seen[f] = n[0] * SLOPE[0] + n[1] * SLOPE[1] - n[2] > 1e-9 * (Math.abs(n[0]) + Math.abs(n[1]) + Math.abs(n[2]));
      face.forEach(function (i, k) {
        var j = face[(k + 1) % face.length], key = Math.min(i, j) + "-" + Math.max(i, j);
        edges[key] = edges[key] || { a: i, b: j, seen: false };
        if (seen[f]) { edges[key].seen = true; }
      });
    });
    faces.forEach(function (face, f) { if (seen[f]) { d.shape("skin", face.map(function (i) { return at(corners[i]); })); } });
    [false, true].forEach(function (plain) {
      Object.keys(edges).forEach(function (key) {
        var edge = edges[key], a = at(corners[edge.a]), b = at(corners[edge.b]);
        if (edge.seen === plain) { d.line(plain ? "edge" : "hidden", a[0], a[1], b[0], b[1]); }
      });
    });
    return seen;
  }
  // Draws the flat shape a cut through a solid leaves.
  function solidMore(figure, rich, say) {
    var d = new Drawing(say.marked), unit = say(figure.unit), said = [], TURN = Math.PI / 180, SQUASH = 0.3;
    function label(value) {
      var text = say(value);
      text = sized(value) === null ? text : text + (unit ? " " + unit : "");
      said.push(text);
      return text;
    }
    function between(value, low, high) { return Math.max(low, Math.min(high, value)); }
    function path(css, text) { d.parts.push('<path class="' + css + '" d="' + text + '"/>'); }
    function beside(a, b, text, side) {
      var dx = b[0] - a[0], dy = b[1] - a[1], long = Math.sqrt(dx * dx + dy * dy) || 1, nx = side * -dy / long, ny = side * dx / long;
      var away = 7 + Math.abs(nx) * wideOf(text) / 2 + Math.abs(ny) * halfOf(text);
      d.text(text, (a[0] + b[0]) / 2 + nx * away, (a[1] + b[1]) / 2 + ny * away);
    }
    function measure(x, y1, y2, text, side) {
      d.line("measure", x, y1, x, y2);
      d.line("measure", x - 4, y1, x + 4, y1);
      d.line("measure", x - 4, y2, x + 4, y2);
      d.text(text, x + side * (8 + wideOf(text) / 2), (y1 + y2) / 2);
    }
    function done() { return d.done("solid", (typeof figure.solid === "string" ? figure.solid : "solid") + ": " + said.join(", ")); }
    function polygon(css, corners) { d.shape(css, corners); }
    // A flat sheet that cuts through, drawn before the solid, which then stands in front of it.
    var reach = null;
    function sheet(corners) {
      polygon("plane", corners);
      var xs = corners.map(function (c) { return c[0]; });
      reach = [Math.min.apply(null, xs), Math.max.apply(null, xs)];
    }
    // Where a measure goes on the left or the right of the solid: clear of a sheet that cuts through it.
    function clear(x, side) { return reach === null ? x : side < 0 ? Math.min(x, reach[0] - 6) : Math.max(x, reach[1] + 6); }

    // ---- round solids: a cylinder, a cone, a frustum and a hemisphere, alone or one on another ----
    function roundSize(part, alone) {
      var whole = part.diameter !== undefined, R = sized(whole ? part.diameter : part.radius), H = sized(part.height), T = sized(part.top);
      if (R !== null && whole) { R /= 2; }
      if (part.solid === "hemisphere" || part.solid === "sphere") { R = R === null ? 1 : R; return { R: R, T: 0, H: part.solid === "sphere" ? 2 * R : R }; }
      if (R === null) { R = H === null ? 1 : H * 0.4; }
      if (H === null) { H = R * 2; }
      if (alone) { H = between(H, R * 2 / 2.5, R * 2 * 2.5); }
      return { R: R, T: part.solid === "frustum" ? (T === null ? R * 0.55 : T) : part.solid === "cone" ? 0 : R, H: H };
    }
    function half(css, cx, cy, rx, far) {
      path(css, "M" + r(cx - rx) + " " + r(cy) + " A" + r(rx) + " " + r(rx * SQUASH) + " 0 0 " + (far ? 1 : 0) + " " + r(cx + rx) + " " + r(cy));
      d.room(cx - rx, cy - rx * SQUASH).room(cx + rx, cy + rx * SQUASH);
    }
    function oval(css, cx, cy, rx) {
      d.parts.push('<ellipse class="' + css + '" cx="' + r(cx) + '" cy="' + r(cy) + '" rx="' + r(rx) + '" ry="' + r(rx * SQUASH) + '"/>');
      d.room(cx - rx, cy - rx * SQUASH).room(cx + rx, cy + rx * SQUASH);
    }
    // One round solid standing on the level `base`: returns where its top is and how far it reaches to the right.
    function round(part, size, base, u, how) {
      var kind = part.solid, flip = part.flip === true, h = size.H * u, R = size.R * u, T = size.T * u;
      var low = flip ? T : R, top = flip ? R : T, y1 = base - h, lean = part.oblique === true ? 0.35 * h : 0;
      var whole = part.diameter !== undefined, across = whole ? part.diameter : part.radius, text;
      var cut = how.alone ? figure.cut : undefined, yc = base - h * 0.5, rc = (low + top) / 2, xc = lean / 2, a = 1.5 * Math.max(low, top), turned = -50 * TURN;
      if (kind === "hemisphere" || kind === "sphere") { yc = kind === "sphere" ? base - R * 1.5 : flip ? base - R * 0.55 : base - R * 0.45; rc = R * 0.87; a = 1.5 * R; }
      if (how.body) { body(); }
      function body() {
      if (cut === "parallel" || cut === "slanted") {
        var tilt = cut === "slanted" ? 0.42 : 0;
        sheet([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(function (s) { return [xc + a * s[0] + 0.3 * a * s[1], yc - 0.34 * a * s[1] - tilt * a * s[0]]; }));
      }
      if (cut === "perpendicular") {
        sheet([[-1, base + 14], [1, base + 14], [1, y1 - 14], [-1, y1 - 14]].map(function (s) { return [xc + a * s[0] * Math.cos(turned), s[1] - a * s[0] * SQUASH * Math.sin(turned)]; }));
      }
      if (kind === "sphere") {
        d.circle("body", 0, base - R, R);
        half("edge", 0, base - R, R, false); half("hidden", 0, base - R, R, true);
      } else if (kind === "hemisphere" && !flip) {
        path("skin", "M" + r(-R) + " " + r(base) + " A" + r(R) + " " + r(R) + " 0 0 1 " + r(R) + " " + r(base) + " A" + r(R) + " " + r(R * SQUASH) + " 0 0 1 " + r(-R) + " " + r(base) + " Z");
        path("edge", "M" + r(-R) + " " + r(base) + " A" + r(R) + " " + r(R) + " 0 0 1 " + r(R) + " " + r(base));
        d.room(-R, base - R).room(R, base);
        half("edge", 0, base, R, false); half(how.under ? "edge" : "hidden", 0, base, R, true);
      } else if (kind === "hemisphere") {
        path("skin", "M" + r(-R) + " " + r(y1) + " A" + r(R) + " " + r(R) + " 0 0 0 " + r(R) + " " + r(y1) + " Z");
        path("edge", "M" + r(-R) + " " + r(y1) + " A" + r(R) + " " + r(R) + " 0 0 0 " + r(R) + " " + r(y1));
        d.room(-R, y1).room(R, base);
        oval("body", 0, y1, R);
      } else {
        path("skin", "M" + r(-low) + " " + r(base) + " L" + r(lean - top) + " " + r(y1) +
          (top ? " A" + r(top) + " " + r(top * SQUASH) + " 0 0 1 " + r(lean + top) + " " + r(y1) : "") + " L" + r(low) + " " + r(base) +
          (low ? " A" + r(low) + " " + r(low * SQUASH) + " 0 0 1 " + r(-low) + " " + r(base) : "") + " Z");
        if (low) { half("edge", 0, base, low, false); half(how.under ? "edge" : "hidden", 0, base, low, true); }
        d.line("edge", -low, base, lean - top, y1);
        d.line("edge", low, base, lean + top, y1);
        if (top) { oval("body", lean, y1, top); }
      }
      // Water, to a depth from the bottom: its surface is as wide as the solid is there.
      if (how.alone && figure.water !== undefined && kind !== "sphere") {
        var depth = [].concat(figure.water), deep = sized(depth[0]), w = deep === null ? 0.55 * h : Math.min(h, deep * u), ys = base - w, wide;
        if (kind === "hemisphere") { wide = flip ? Math.sqrt(Math.max(0, R * R - (R - w) * (R - w))) : Math.sqrt(Math.max(0, R * R - w * w)); }
        else { wide = low + (top - low) * w / h; }
        var xs = lean * w / h;
        if (kind === "hemisphere" && flip) {
          path("water", "M" + r(-wide) + " " + r(ys) + " A" + r(R) + " " + r(R) + " 0 0 0 " + r(wide) + " " + r(ys) + " A" + r(wide) + " " + r(wide * SQUASH) + " 0 0 1 " + r(-wide) + " " + r(ys) + " Z");
        } else if (kind === "hemisphere") {
          path("water", "M" + r(-R) + " " + r(base) + " A" + r(R) + " " + r(R) + " 0 0 1 " + r(-wide) + " " + r(ys) + " A" + r(wide) + " " + r(wide * SQUASH) + " 0 0 0 " + r(wide) + " " + r(ys) +
            " A" + r(R) + " " + r(R) + " 0 0 1 " + r(R) + " " + r(base) + " A" + r(R) + " " + r(R * SQUASH) + " 0 0 1 " + r(-R) + " " + r(base) + " Z");
        } else {
          path("water", "M" + r(-low) + " " + r(base) + " L" + r(xs - wide) + " " + r(ys) + " A" + r(wide) + " " + r(wide * SQUASH) + " 0 0 0 " + r(xs + wide) + " " + r(ys) + " L" + r(low) + " " + r(base) +
            (low ? " A" + r(low) + " " + r(low * SQUASH) + " 0 0 1 " + r(-low) + " " + r(base) : "") + " Z");
        }
        oval("level", xs, ys, wide);
        text = label(depth[0]);
        measure(-Math.max(low, top, kind === "hemisphere" ? R : 0) - 16, base, ys, text, -1);
        if (depth.length > 1) {
          d.line("measure", xs, ys, xs + wide, ys);
          text = label(depth[1]);
          d.text(text, xs + wide / 2, wide * SQUASH > 2 * halfOf(text) + 12 ? ys - 6 - halfOf(text) : ys - wide * SQUASH - 5 - halfOf(text));
        }
      }
      // The flat shape a cut leaves, drawn on the solid.
      if (cut === "parallel" || cut === "slanted") {
        var lift = cut === "slanted" ? 0.42 : 0, points = [];
        for (var k = 0; k < 48; k++) { var t = k / 48 * 2 * Math.PI; points.push([xc + rc * Math.cos(t), yc - rc * SQUASH * Math.sin(t) - lift * rc * Math.cos(t)]); }
        polygon("cut", points);
      }
      if (cut === "perpendicular") {
        var cos = Math.cos(turned), sin = Math.sin(turned);
        if (kind === "sphere" || kind === "hemisphere") {
          var ring = [], cy = kind === "sphere" ? base - R : flip ? y1 : base, from = kind === "sphere" ? 0 : flip ? Math.PI : 0, sweep = kind === "sphere" ? 2 * Math.PI : Math.PI;
          for (var q = 0; q <= 40; q++) { var turn = from + sweep * q / 40; ring.push([R * Math.cos(turn) * cos, cy - R * Math.sin(turn) - R * Math.cos(turn) * SQUASH * sin]); }
          polygon("cut", ring);
        } else {
          polygon("cut", [[-low * cos, base + low * SQUASH * sin], [low * cos, base - low * SQUASH * sin], [lean + top * cos, y1 - top * SQUASH * sin], [lean - top * cos, y1 + top * SQUASH * sin]]);
        }
      }
      }
      if (!how.labels) { return { top: y1, reach: Math.max(low, lean + top, kind === "hemisphere" || kind === "sphere" ? R : 0) }; }
      // Its measures. A radius is drawn on a flat face that is seen, or dashed across one that is hidden.
      var right = Math.max(low, lean + top, kind === "hemisphere" || kind === "sphere" ? R : 0);
      function radius(y, rx, cx, value, hidden, above, full) {
        text = label(value);
        if (how.told[text + "@r"]) { said.pop(); return; }
        how.told[text + "@r"] = true;
        d.line(hidden || how.over ? "hidden" : "edge", full ? cx - rx : cx, y, cx + rx, y);
        d.circle("dot", cx, y, 2.2);
        d.text(text, full ? cx : cx + rx / 2, above === "line" ? y - 6 - halfOf(text) : above ? y - rx * SQUASH - 12 : y + (hidden && !how.under ? rx * SQUASH + 12 : 6 + halfOf(text)));
      }
      if (across !== undefined) {
        if (kind === "sphere") { radius(base - R, R, 0, across, false, "line", whole); }
        else if (kind === "hemisphere") { radius(flip ? y1 : base, R, 0, across, !flip, flip, whole); }
        else if (kind === "cylinder" && !how.under && !how.over) { radius(y1, top, lean, across, false, true, whole); }
        else if (flip) { radius(y1, top, lean, across, false, true, whole); }
        else { radius(base, low, 0, across, true, false, whole); }
      }
      if (kind === "frustum" && part.top !== undefined) { radius(flip ? base : y1, flip ? low : top, flip ? 0 : lean, part.top, flip, !flip, false); }
      if (part.height !== undefined) {
        if (kind === "cylinder" && !lean && !how.stacked && reach === null) { text = label(part.height); d.text(text, right + 8 + wideOf(text) / 2, base - h / 2); }
        else {
          if (kind === "cone" || lean) { d.line("hidden", flip ? 0 : lean, y1, flip ? 0 : lean, base); }
          measure(clear(right + 18, 1), base, y1, label(part.height), 1);
        }
      }
      if (part.slant !== undefined && kind !== "cylinder") { beside([-low, base], [lean - top, y1], label(part.slant), -1); }
      return { top: y1, reach: right };
    }

    // ---- solids with flat faces: a pyramid on any regular base, prisms, and boxes one on another ----
    // Its corners and faces in its own units, standing on the level 0, with what to write on it.
    function flatSolid(part) {
      var corners = [], faces = [], notes = [], n, k, base = part.base, H = sized(part.height), lean, ring;
      function loop(count, from) { var out = []; for (var i = 0; i < count; i++) { out.push(from + i); } return out; }
      // A regular polygon on the floor with a side facing the reader, about [0, 0].
      function floor(count, side, y, dx) {
        var reach = side / (2 * Math.sin(Math.PI / count)), out = [];
        for (var i = 0; i < count; i++) { var turn = -Math.PI / 2 - Math.PI / count + 2 * Math.PI * i / count; out.push([reach * Math.cos(turn) + (dx || 0), y, reach * Math.sin(turn)]); }
        return out;
      }
      if (Array.isArray(part.box)) {
        var L = sized(part.box[0]), W = sized(part.box[1]), tall = sized(part.box[2]), known = [L, W, tall].filter(function (v) { return v !== null; });
        var usual = known.length ? known.reduce(function (sum, v) { return sum + v; }, 0) / known.length : 1;
        L = L === null ? usual : L; W = W === null ? usual : W; tall = tall === null ? usual : tall;
        if (part.clamp) { var most = Math.max(L, W, tall); L = Math.max(L, most / 4); W = Math.max(W, most / 4); tall = Math.max(tall, most / 4); }
        corners = [[0, 0, 0], [L, 0, 0], [L, 0, W], [0, 0, W], [0, tall, 0], [L, tall, 0], [L, tall, W], [0, tall, W]];
        faces = [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]];
        return { corners: corners, faces: faces, box: [L, W, tall], high: tall, wide: L, deep: W };
      }
      if (part.solid === "pyramid") {
        n = part.sides === undefined ? 4 : part.sides;
        var front = sized(Array.isArray(base) ? base[0] : base), deep = Array.isArray(base) ? sized(base[1]) : null;
        front = front === null ? (deep === null ? (H === null ? 1 : H) : deep) : front;
        if (n === 4) {
          deep = deep === null ? front : between(deep, front / 2.5, front * 2.5);
          ring = [[-front / 2, 0, -deep / 2], [front / 2, 0, -deep / 2], [front / 2, 0, deep / 2], [-front / 2, 0, deep / 2]];
        } else { ring = floor(n, front, 0); }
        H = H === null ? front * 0.9 : between(H, front / 2.5, front * 2.5);
        lean = part.oblique === true ? 0.45 * H : 0;
        corners = ring.concat([[lean, H, 0]]);
        faces = [loop(n, 0)].concat(loop(n, 0).map(function (i) { return [i, (i + 1) % n, n]; }));
        return { corners: corners, faces: faces, pyramid: n, high: H, front: front, deep: deep };
      }
      // A prism lying on a side: its triangle or its trapezoid in front, and its length running back.
      var long = sized(part.length), shape;
      if (Array.isArray(part.triangle)) {
        var a = sized(part.triangle[0]), b = sized(part.triangle[1]), c = sized(part.triangle[2]);
        if (a === null || b === null || c === null || a + b <= c || a + c <= b || b + c <= a) { a = a || 1; b = c = a; }
        var x = (a * a + c * c - b * b) / (2 * a), y = Math.sqrt(Math.max(0, c * c - x * x));
        shape = [[0, 0], [a, 0], [x, y]];
      } else if (Array.isArray(part.trapezoid)) {
        var bottom = sized(part.trapezoid[0]), over = sized(part.trapezoid[1]), up = sized(part.trapezoid[2]);
        bottom = bottom === null ? 1 : bottom; over = over === null ? bottom * 0.6 : over; up = up === null ? bottom * 0.6 : up;
        shape = [[0, 0], [bottom, 0], [(bottom + over) / 2, up], [(bottom - over) / 2, up]];
      }
      if (shape) {
        var widest = Math.max.apply(null, shape.map(function (p) { return p[0]; })) - Math.min.apply(null, shape.map(function (p) { return p[0]; }));
        long = long === null ? widest * 1.5 : between(long, widest / 2.5, widest * 3);
        n = shape.length;
        corners = shape.map(function (p) { return [p[0], p[1], 0]; }).concat(shape.map(function (p) { return [p[0], p[1], long]; }));
        faces = [loop(n, 0), loop(n, n)].concat(loop(n, 0).map(function (i) { return [i, (i + 1) % n, n + (i + 1) % n, n + i]; }));
        return { corners: corners, faces: faces, lying: shape, long: long };
      }
      // A prism standing on a regular base.
      n = part.sides;
      var side = sized(base);
      side = side === null ? (H === null ? 1 : H * 0.5) : side;
      H = H === null ? side * 2 : between(H, side / 2, side * 6);
      lean = part.oblique === true ? 0.4 * H : 0;
      corners = floor(n, side, 0).concat(floor(n, side, H, lean));
      faces = [loop(n, 0), loop(n, n)].concat(loop(n, 0).map(function (i) { return [i, (i + 1) % n, n + (i + 1) % n, n + i]; }));
      return { corners: corners, faces: faces, standing: n, high: H, side: side };
    }
    // Where a level line across the floor from front to back, through the middle, meets the base: its near and far ends.
    function through(ring) {
      var hits = [];
      ring.forEach(function (a, i) {
        var b = ring[(i + 1) % ring.length];
        if ((a[0] <= 0) !== (b[0] <= 0)) { var t = a[0] / (a[0] - b[0]); hits.push([0, a[1] + t * (b[1] - a[1]), a[2] + t * (b[2] - a[2])]); }
      });
      hits.sort(function (p, q) { return p[2] - q[2]; });
      return hits.length >= 2 ? [hits[0], hits[hits.length - 1]] : null;
    }
    function flat(part, solid, at, how) {
      var corners = solid.corners, cut = how.alone ? figure.cut : undefined, n, section = null, plane = null, i;
      var xs = corners.map(function (c) { return c[0]; }), zs = corners.map(function (c) { return c[2]; }), ys = corners.map(function (c) { return c[1]; });
      var span = { x: [Math.min.apply(null, xs), Math.max.apply(null, xs)], y: [Math.min.apply(null, ys), Math.max.apply(null, ys)], z: [Math.min.apply(null, zs), Math.max.apply(null, zs)] };
      var m = 0.22 * Math.max(span.x[1] - span.x[0], span.y[1] - span.y[0], span.z[1] - span.z[0]);
      if (cut === "parallel" && solid.lying) {
        var back = solid.long / 2;
        section = solid.lying.map(function (p) { return [p[0], p[1], back]; });
        var drop = Math.max(m, 32 / how.u + back * SLOPE[1]);
        plane = [[span.x[0] - m, span.y[0] - drop, back], [span.x[1] + m, span.y[0] - drop, back], [span.x[1] + m, span.y[1] + m, back], [span.x[0] - m, span.y[1] + m, back]];
      } else if (cut === "parallel") {
        // Half way up, level with the floor: the shape of the base, as large as the solid is there.
        var level = (span.y[1] - span.y[0]) / 2;
        n = solid.pyramid || solid.standing || 4;
        section = [];
        for (i = 0; i < n; i++) {
          var low = corners[i], high = solid.pyramid ? corners[n] : corners[(solid.box ? 4 : n) + i];
          section.push([(low[0] + high[0]) / 2, level, (low[2] + high[2]) / 2]);
        }
        var floorX = corners.slice(0, n).map(function (c) { return c[0]; }), floorZ = corners.slice(0, n).map(function (c) { return c[2]; });
        var lean = solid.pyramid ? (corners[n][0] - (Math.min.apply(null, floorX) + Math.max.apply(null, floorX)) / 2) / 2 : solid.standing ? (corners[n][0] - corners[0][0]) / 2 : 0;
        plane = [[Math.min.apply(null, floorX) - m + lean, level, Math.min.apply(null, floorZ) - m], [Math.max.apply(null, floorX) + m + lean, level, Math.min.apply(null, floorZ) - m],
          [Math.max.apply(null, floorX) + m + lean, level, Math.max.apply(null, floorZ) + m], [Math.min.apply(null, floorX) - m + lean, level, Math.max.apply(null, floorZ) + m]];
      } else if (cut === "perpendicular" && solid.lying) {
        // Through the top corner and square to the side the triangle stands on, along the whole length.
        var tip = solid.lying.reduce(function (best, p) { return p[1] > best[1] ? p : best; }, solid.lying[0]);
        section = [[tip[0], 0, 0], [tip[0], tip[1], 0], [tip[0], tip[1], solid.long], [tip[0], 0, solid.long]];
        plane = [[tip[0], -m, -m], [tip[0], span.y[1] + m, -m], [tip[0], span.y[1] + m, solid.long + m], [tip[0], -m, solid.long + m]];
      } else if (cut === "perpendicular") {
        n = solid.pyramid || solid.standing || 4;
        var mid = solid.box ? (span.x[0] + span.x[1]) / 2 : 0, ends = through(corners.slice(0, n).map(function (c) { return [c[0] - mid, c[1], c[2]]; }));
        if (ends) {
          ends = ends.map(function (p) { return [p[0] + mid, p[1], p[2]]; });
          var top = span.y[1], dx = solid.standing ? corners[n][0] - corners[0][0] : 0;
          section = solid.pyramid ? [ends[0], ends[1], corners[n]] : [ends[0], ends[1], [ends[1][0] + dx, top, ends[1][2]], [ends[0][0] + dx, top, ends[0][2]]];
          plane = [[mid, -m, span.z[0] - m], [mid, -m, span.z[1] + m], [mid + (solid.pyramid ? 0 : dx), top + m, span.z[1] + m], [mid + (solid.pyramid ? 0 : dx), top + m, span.z[0] - m]];
        }
      }
      if (plane) { sheet(plane.map(at)); }
      hull(d, corners, solid.faces, at);
      if (section) { polygon("cut", section.map(at)); }
      return span;
    }

    // ---- one solid, several one on another, or several side by side: all at one scale ----
    var inRow = Array.isArray(figure.row);
    var parts = inRow || Array.isArray(figure.stack) ? (inRow ? figure.row : figure.stack).filter(function (part) { return part && typeof part === "object"; }) : [figure];
    var alone = parts.length === 1 && !inRow, isRound = function (part) { return ["cylinder", "cone", "frustum", "hemisphere", "sphere"].indexOf(part.solid) >= 0; };
    var sizes = parts.map(function (part) { return isRound(part) ? roundSize(part, alone) : flatSolid(alone && Array.isArray(part.box) ? Object.assign({ clamp: true }, part) : part); });
    var highs = [], wides = [];
    parts.forEach(function (part, i) {
      var s = sizes[i];
      if (isRound(part)) { highs.push(s.H); wides.push(Math.max(2 * s.R, 2 * s.T)); return; }
      var xs = s.corners.map(function (c) { return c[0] + c[2] * SLOPE[0]; }), ys = s.corners.map(function (c) { return c[1] + c[2] * SLOPE[1]; });
      highs.push(Math.max.apply(null, ys) - Math.min.apply(null, ys));
      wides.push(Math.max.apply(null, xs) - Math.min.apply(null, xs));
    });
    function sum(list) { return list.reduce(function (total, one) { return total + one; }, 0); }
    // One on another, the solids share the height of the picture. Side by side, they share its width.
    var u = inRow ? Math.min(150 / Math.max.apply(null, highs.concat(1e-9)), 300 / Math.max(sum(wides), 1e-9)) :
      160 / Math.max(sum(highs), Math.max.apply(null, wides.concat(1e-9)));
    // Every solid of a stack is drawn before anything is written, so that no solid covers the measure of another.
    function several(parts, sizes) {
    var told = {};
    [true, false].forEach(function (bodies) {
    var base = 0, from = d.parts.length;
    parts.forEach(function (part, i) {
      var s = sizes[i], how = { alone: alone, body: bodies, labels: !bodies, told: told, under: i > 0, over: i < parts.length - 1, stacked: !alone, u: u };
      if (isRound(part)) { base = round(part, s, base, u, how).top; return; }
      // A solid with flat faces stands with the middle of its floor on the middle line of the stack.
      var level = base, cx = 0, cz = 0;
      if (s.box) { cx = s.box[0] / 2; cz = s.box[1] / 2; }
      if (s.lying) { cx = (s.lying[0][0] + s.lying[1][0]) / 2; cz = s.long / 2; }
      var at = function (p) { return [(p[0] - cx + (p[2] - cz) * SLOPE[0]) * u, level - (p[1] + (p[2] - cz) * SLOPE[1]) * u]; };
      if (bodies) { flat(part, s, at, how); }
      var c = s.corners, text, n;
      base = level - (s.high !== undefined ? s.high : Math.max.apply(null, c.map(function (p) { return p[1]; }))) * u;
      if (bodies) { return; }
      // The side a solid stands on is written once, where the solid under it has the same.
      function once(value) { var key = String(value !== null && typeof value === "object" ? say(value) : value) + "@side"; if (told[key]) { return false; } told[key] = true; return true; }
      if (s.box) {
        var L = s.box[0], W = s.box[1], T = s.box[2];
        if (part.box[0] !== "" && once(part.box[0])) { text = label(part.box[0]); d.text(text, at([L / 2, 0, 0])[0], at([L / 2, 0, 0])[1] + 8 + halfOf(text)); }
        if (part.box[2] !== "") { text = label(part.box[2]); d.text(text, at([0, T / 2, 0])[0] - 8 - wideOf(text) / 2, at([0, T / 2, 0])[1]); }
        if (part.box[1] !== "") { beside(at([L, 0, 0]), at([L, 0, W]), label(part.box[1]), 1); }
      } else if (s.pyramid) {
        n = s.pyramid;
        var tip = at(c[n]), foot = at([0, 0, 0]), frontMid = at([(c[0][0] + c[1][0]) / 2, 0, (c[0][2] + c[1][2]) / 2]);
        if (part.base !== undefined && once(Array.isArray(part.base) ? part.base[0] : part.base)) {
          text = label(Array.isArray(part.base) ? part.base[0] : part.base);
          d.text(text, frontMid[0], frontMid[1] + 8 + halfOf(text));
          if (Array.isArray(part.base) && part.base.length > 1) { beside(at(c[1]), at(c[2]), label(part.base[1]), 1); }
        }
        if (part.height !== undefined) {
          d.line("hidden", tip[0], tip[1], part.oblique === true ? tip[0] : foot[0], foot[1]);
          measure(clear(Math.min.apply(null, c.map(function (p) { return at(p)[0]; })) - 18, -1), foot[1], tip[1], label(part.height), -1);
        }
        [].concat(part.slant === undefined ? [] : part.slant).forEach(function (slant, which) {
          // The slant height of a face: from the tip straight down the face to the middle of its edge.
          var a = c[which === 0 ? 0 : 1], b = c[which === 0 ? 1 : 2], mid = at([(a[0] + b[0]) / 2, 0, (a[2] + b[2]) / 2]);
          text = label(slant);
          d.line("slant", tip[0], tip[1], mid[0], mid[1]);
          var sx = mid[0] + 0.42 * (tip[0] - mid[0]) + (which === 0 ? -1 : 1) * (7 + wideOf(text) / 2), sy = mid[1] + 0.42 * (tip[1] - mid[1]);
          d.text(text, sx, sy);
        });
      } else if (s.lying) {
        var shape = s.lying, last = shape.length - 1;
        if (Array.isArray(part.triangle)) {
          text = label(part.triangle[0]);
          d.text(text, at([shape[1][0] / 2, 0, 0])[0], at([0, 0, 0])[1] + 8 + halfOf(text));
          // The side on the right is written inside the triangle, since the face beyond it runs back from there.
          beside(at(c[1]), at(c[2]), label(part.triangle[1]), 1);
          beside(at(c[2]), at(c[0]), label(part.triangle[2]), 1);
          if (part.height !== undefined) {
            d.line("hidden", at(c[2])[0], at(c[2])[1], at([shape[2][0], 0, 0])[0], at([shape[2][0], 0, 0])[1]);
            text = label(part.height);
            d.text(text, at([shape[2][0], shape[2][1] * 0.4, 0])[0] + 6 + wideOf(text) / 2, at([shape[2][0], shape[2][1] * 0.4, 0])[1]);
          }
        } else {
          text = label(part.trapezoid[0]);
          d.text(text, at([shape[1][0] / 2, 0, 0])[0], at([0, 0, 0])[1] + 8 + halfOf(text));
          text = label(part.trapezoid[1]);
          d.text(text, at([shape[1][0] / 2, shape[2][1], 0])[0], at([0, shape[2][1], 0])[1] - 6 - halfOf(text));
          d.line("hidden", at([shape[3][0], shape[3][1], 0])[0], at([0, shape[3][1], 0])[1], at([shape[3][0], 0, 0])[0], at([0, 0, 0])[1]);
          text = label(part.trapezoid[2]);
          d.text(text, at([shape[3][0], 0, 0])[0] + 6 + wideOf(text) / 2, at([0, shape[3][1] * 0.42, 0])[1]);
        }
        if (part.length !== undefined) { beside(at(c[1]), at(c[shape.length + 1]), label(part.length), 1); }
      } else {
        n = s.standing;
        var frontLow = at([(c[0][0] + c[1][0]) / 2, 0, (c[0][2] + c[1][2]) / 2]), rightmost = c.slice(0, n).reduce(function (best, p) { return at(p)[0] > at(best)[0] ? p : best; }, c[0]);
        if (part.base !== undefined && once(part.base)) { text = label(part.base); d.text(text, frontLow[0], frontLow[1] + 8 + halfOf(text)); }
        if (part.height !== undefined) {
          var edgeLow = at(rightmost), edgeHigh = at(c[n + c.indexOf(rightmost)]);
          if (part.oblique === true || reach !== null) { measure(clear(Math.max(edgeLow[0], edgeHigh[0]) + 18, 1), edgeLow[1], edgeHigh[1], label(part.height), 1); }
          else { text = label(part.height); d.text(text, edgeLow[0] + 8 + wideOf(text) / 2, (edgeLow[1] + edgeHigh[1]) / 2); }
        }
      }
    });
    // What is written lies over the solid, so each word has a rim of the solid's own colour to be read against.
    if (!bodies) { d.parts.splice(from, 0, '<g class="over">'); d.parts.push("</g>"); }
    });
    }
    if (!inRow) { several(parts, sizes); return done(); }
    // Side by side: each solid is drawn on its own, then set to the right of the one before it.
    var whole = d, right = 0;
    parts.forEach(function (part, i) {
      d = new Drawing(say.marked);
      several([part], [sizes[i]]);
      var one = d, shift = i ? right + 30 - one.left : 0;
      d = whole;
      if (!one.parts.length) { return; }
      d.parts.push('<g transform="translate(' + r(shift) + ' 0)">' + one.parts.join("") + "</g>");
      d.room(one.left + shift, one.top).room(one.right + shift, one.bottom);
      right = one.right + shift;
    });
    return done();
  }
  // Whether a solid is one of the first five as they have always been drawn, with nothing added to it.
  function plainSolid(figure) {
    if (typeof figure.solid !== "string" || ["cylinder", "cone", "sphere", "pyramid", "prism"].indexOf(figure.solid) < 0) { return false; }
    if (["stack", "flip", "oblique", "water", "cut", "sides", "triangle", "trapezoid", "top"].some(function (name) { return figure[name] !== undefined; }) || Array.isArray(figure.slant)) { return false; }
    // A measure that is a letter is written as it is, and the solid drawn at a middling size.
    return ["radius", "diameter", "height", "slant", "length"].concat([].concat(figure.base === undefined ? [] : "base")).every(function (name) {
      return [].concat(figure[name] === undefined ? [] : figure[name]).every(function (value) { return value === "?" || sized(value) !== null; });
    });
  }

  // A box of any size: {box: [length, width, height], unit, cube, diagonal, floor_diagonal, water}, or two or three
  // boxes joined, {box: [[...], [...]], join}. Drawn in proportion, with each edge written beside it as the pack
  // wrote it: a fraction, a decimal, a letter, or "?" for the one the problem asks for. The box of whole unit
  // cubes that a sheet has always drawn is web/pages.js's.
  function cuboid(figure, rich, say) {
    var d = new Drawing(say.marked), unit = say(figure.unit), said = [];
    var boxes = (Array.isArray(figure.box) && Array.isArray(figure.box[0]) ? figure.box : [figure.box]).filter(Array.isArray), top = figure.join === "top";
    function label(value) {
      var text = say(value);
      text = sized(value) === null ? text : text + (unit ? " " + unit : "");
      said.push(text);
      return text;
    }
    // What is written is kept until every box is drawn, so that no box covers the measure of another.
    var words = [];
    function write(text, x, y) { words.push([text, x, y]); }
    function beside(a, b, text, side) {
      var dx = b[0] - a[0], dy = b[1] - a[1], long = Math.sqrt(dx * dx + dy * dy) || 1, nx = side * -dy / long, ny = side * dx / long;
      var away = 7 + Math.abs(nx) * wideOf(text) / 2 + Math.abs(ny) * halfOf(text);
      write(text, (a[0] + b[0]) / 2 + nx * away, (a[1] + b[1]) / 2 + ny * away);
    }
    if (!boxes.length) { d.room(0, 0).room(40, 40); return d.done("box", ""); }
    // An edge that is "?" or a letter is drawn as long as the others are on the whole. A box is in proportion as far
    // as 5 to 2, and boxes joined as far as 5 to 1.
    var known = [].concat.apply([], boxes).map(sized).filter(function (v) { return v !== null; });
    var usual = known.length ? known.reduce(function (sum, v) { return sum + v; }, 0) / known.length : 1, most = Math.max.apply(null, known.concat(usual));
    var sizes = boxes.map(function (box) { return [0, 1, 2].map(function (i) { var v = sized(box[i]); return Math.max(v === null ? usual : v, most / (boxes.length > 1 ? 5 : 2.5)); }); });
    var deepest = Math.max.apply(null, sizes.map(function (s) { return s[1]; })), x0 = 0, y0 = 0;
    // Where each box stands: side by side from the left with their backs in line, or one on another from the back left corner.
    var origins = sizes.map(function (s) {
      var at = [x0, y0, deepest - s[1]];
      if (top) { y0 += s[2]; } else { x0 += s[0]; }
      return at;
    });
    var reachX = Math.max.apply(null, sizes.map(function (s, i) { return origins[i][0] + s[0] + deepest * SLOPE[0]; }));
    var reachY = Math.max.apply(null, sizes.map(function (s, i) { return origins[i][1] + s[2] + deepest * SLOPE[1]; }));
    var u = 170 / Math.max(reachX, reachY);
    function at(p) { return [(p[0] + p[2] * SLOPE[0]) * u, -(p[1] + p[2] * SLOPE[1]) * u]; }
    sizes.forEach(function (s, i) {
      var o = origins[i], L = s[0], W = s[1], H = s[2], last = i === sizes.length - 1, text;
      function P(x, y, z) { return at([o[0] + x, o[1] + y, o[2] + z]); }
      var corners = [[0, 0, 0], [L, 0, 0], [L, 0, W], [0, 0, W], [0, H, 0], [L, H, 0], [L, H, W], [0, H, W]].map(function (c) { return [o[0] + c[0], o[1] + c[1], o[2] + c[2]]; });
      hull(d, corners, [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]], at);
      // Packed with small cubes, the three faces that are seen are ruled at each cube.
      var edge = boxes.length === 1 && figure.cube !== undefined ? sized(figure.cube) : null, k;
      if (edge && L / edge <= 40 && W / edge <= 40 && H / edge <= 40) {
        for (k = 1; k * edge < L - 1e-9; k++) { d.line("unit", P(k * edge, 0, 0)[0], P(k * edge, 0, 0)[1], P(k * edge, H, 0)[0], P(k * edge, H, 0)[1]); d.line("unit", P(k * edge, H, 0)[0], P(k * edge, H, 0)[1], P(k * edge, H, W)[0], P(k * edge, H, W)[1]); }
        for (k = 1; k * edge < H - 1e-9; k++) { d.line("unit", P(0, k * edge, 0)[0], P(0, k * edge, 0)[1], P(L, k * edge, 0)[0], P(L, k * edge, 0)[1]); d.line("unit", P(L, k * edge, 0)[0], P(L, k * edge, 0)[1], P(L, k * edge, W)[0], P(L, k * edge, W)[1]); }
        for (k = 1; k * edge < W - 1e-9; k++) { d.line("unit", P(0, H, k * edge)[0], P(0, H, k * edge)[1], P(L, H, k * edge)[0], P(L, H, k * edge)[1]); d.line("unit", P(L, 0, k * edge)[0], P(L, 0, k * edge)[1], P(L, H, k * edge)[0], P(L, H, k * edge)[1]); }
      }
      if (boxes.length === 1 && figure.water !== undefined) {
        var depth = sized(figure.water), real = sized(boxes[0][2]), w = depth === null || real === null ? 0.55 * H : Math.min(H, depth / real * H);
        d.shape("water", [P(0, 0, 0), P(L, 0, 0), P(L, w, 0), P(0, w, 0)]);
        d.shape("water", [P(L, 0, 0), P(L, 0, W), P(L, w, W), P(L, w, 0)]);
        d.shape("water level", [P(0, w, 0), P(L, w, 0), P(L, w, W), P(0, w, W)]);
        var foot = P(L, 0, W), surface = P(L, w, W);
        text = label(figure.water);
        d.line("measure", foot[0] + 14, foot[1], foot[0] + 14, surface[1]);
        d.line("measure", foot[0] + 10, foot[1], foot[0] + 18, foot[1]);
        d.line("measure", foot[0] + 10, surface[1], foot[0] + 18, surface[1]);
        write(text, foot[0] + 22 + wideOf(text) / 2, (foot[1] + surface[1]) / 2);
      }
      if (boxes.length === 1 && figure.floor_diagonal !== undefined) {
        var from = P(0, 0, 0), to = P(L, 0, W);
        d.line("hidden", from[0], from[1], to[0], to[1]);
        text = label(figure.floor_diagonal);
        if (text) { beside(from, to, text, -1); }
        // Square to the edge that stands at its far end.
        var far = Math.hypot(from[0] - to[0], from[1] - to[1]) || 1, ax = (from[0] - to[0]) / far * 9, ay = (from[1] - to[1]) / far * 9;
        d.parts.push('<path class="corner" d="M' + r(to[0] + ax) + " " + r(to[1] + ay) + " L" + r(to[0] + ax) + " " + r(to[1] + ay - 9) + " L" + r(to[0]) + " " + r(to[1] - 9) + '"/>');
      }
      if (boxes.length === 1 && figure.diagonal !== undefined) {
        var start = P(0, 0, 0), end = P(L, H, W);
        d.line("slant dashed", start[0], start[1], end[0], end[1]);
        text = label(figure.diagonal);
        if (text) { beside(start, end, text, -1); }
      }
      var box = boxes[i];
      // Its length under its front edge, or over the top where another box stands under it.
      text = label(box[0]);
      if (top && i > 0) { write(text, P(L / 2, H, W)[0], P(L / 2, H, W)[1] - 8 - halfOf(text)); }
      else { write(text, P(L / 2, 0, 0)[0], P(L / 2, 0, 0)[1] + 8 + halfOf(text)); }
      // Its height on the left; for a box that stands to the right of another, beyond its far right edge.
      text = label(box[2]);
      if (!top && i > 0) { write(text, P(L, H / 2, W)[0] + (last ? 8 + wideOf(text) / 2 : -8 - wideOf(text) / 2), P(L, H / 2, last ? W : 0)[1]); }
      else { write(text, P(0, H / 2, 0)[0] - 8 - wideOf(text) / 2, P(0, H / 2, 0)[1]); }
      // Its width along an edge that runs back. Boxes side by side: on the right of the last at the floor, and on the
      // left of another at its top where it is not as wide. One on another: at the floor of the lowest, and on the
      // left of another at its top where it is not as wide. A box of water has its depth on the right, so its width is on the left.
      if (boxes.length === 1 && figure.water !== undefined) { beside(P(0, H, 0), P(0, H, W), label(box[1]), -1); }
      else if (top ? i === 0 : last) { beside(P(L, 0, 0), P(L, 0, W), label(box[1]), 1); }
      else if (String(box[1]) !== String(boxes[top ? 0 : boxes.length - 1][1])) { beside(P(0, H, 0), P(0, H, W), label(box[1]), -1); }
    });
    d.parts.push('<g class="over">');
    words.forEach(function (word) { d.text(word[0], word[1], word[2]); });
    d.parts.push("</g>");
    return d.done("box", said.join(" × "));
  }
  // Whether a box is the one of whole unit cubes that the sheet draws itself.
  function plainBox(figure) {
    var box = figure.box;
    return Array.isArray(box) && box.length === 3 && !["unit", "cube", "diagonal", "floor_diagonal", "water", "join"].some(function (name) { return figure[name] !== undefined; }) &&
      box.every(function (edge, i) { return (typeof edge === "number" && edge % 1 === 0 && edge >= 1 && edge <= 20) || (i === 2 && edge === "?"); });
  }

  // A solid of unit cubes: {cubes: [[2, 1, 1], [1, 0, 0]], view}. Its rows run from the back to the front, and each
  // number is how many cubes stand at that spot. It is drawn from the front, the right and above, on the slant of
  // isometric paper, each cube with the faces of it that are seen. view = "front", "side" or "top" draws the squares
  // seen from there instead: the side is the right side, with the front of the solid on its left.
  function cubeSolid(figure, rich, say) {
    var d = new Drawing(say.marked), layout = Array.isArray(figure.cubes) ? figure.cubes.filter(Array.isArray) : [];
    var rows = layout.length, cols = Math.max.apply(null, layout.map(function (row) { return row.length; }).concat(0)), tall = 0, r, c, k;
    function at(row, col) { var n = row >= 0 && row < rows ? Number(layout[row][col]) : 0; return n > 0 && isFinite(n) ? Math.floor(n) : 0; }
    for (r = 0; r < rows; r++) { for (c = 0; c < cols; c++) { tall = Math.max(tall, at(r, c)); } }
    if (!tall) { d.room(0, 0).room(40, 40); return d.done("cubes", "cubes"); }
    if (figure.view === "front" || figure.view === "side" || figure.view === "top") {
      var across = figure.view === "side" ? rows : cols, up = figure.view === "top" ? rows : tall, edge = Math.min(30, 220 / Math.max(across, up));
      for (var i = 0; i < across; i++) {
        for (var j = 0; j < up; j++) {
          // j counts up from the floor, and down from the back row on the view from above.
          var seen = figure.view === "top" ? at(j, i) > 0 :
            figure.view === "front" ? layout.some(function (row, back) { return at(back, i) > j; }) : layout[rows - 1 - i].some(function (n, col) { return at(rows - 1 - i, col) > j; });
          if (seen) { d.rect("iso-front", i * edge, figure.view === "top" ? j * edge : -(j + 1) * edge, edge, edge); }
        }
      }
      d.room(0, figure.view === "top" ? 0 : -up * edge).room(across * edge, figure.view === "top" ? up * edge : 0);
      return d.done("cubes", "cubes, " + figure.view + " view");
    }
    var COS = Math.cos(Math.PI / 6), SIN = 0.5, s = Math.min(30, 230 / ((cols + rows) * COS), 220 / ((cols + rows) * SIN + tall));
    // A corner of a cube: col along a row to the right, deep from the front row back, high up from the floor.
    function P(col, deep, high) { return [(col + deep) * COS * s, ((col - deep) * SIN - high) * s]; }
    // From the back row to the front, from the left to the right and from the floor up, each cube lies over the ones before it.
    for (r = 0; r < rows; r++) {
      var f = rows - 1 - r;
      for (c = 0; c < cols; c++) {
        for (k = 0; k < at(r, c); k++) {
          if (at(r + 1, c) <= k) { d.shape("iso-front", [P(c, f, k), P(c + 1, f, k), P(c + 1, f, k + 1), P(c, f, k + 1)]); }
          if (at(r, c + 1) <= k) { d.shape("iso-side", [P(c + 1, f, k), P(c + 1, f + 1, k), P(c + 1, f + 1, k + 1), P(c + 1, f, k + 1)]); }
          if (k === at(r, c) - 1) { d.shape("iso-top", [P(c, f, k + 1), P(c + 1, f, k + 1), P(c + 1, f + 1, k + 1), P(c, f + 1, k + 1)]); }
        }
      }
    }
    return d.done("cubes", "cubes");
  }

  // A net: the faces of a solid laid flat, joined along the folds. {net: "box", edges: [2, 3, 4]}, {net: "cube",
  // edge: 3}, {net: "cylinder", radius, height, around}, {net: "cone", radius, slant}, {net: "pyramid", base, slant,
  // sides}, {net: "prism", triangle: [a, b, c], length}, each from the solid's own measures, with unit and
  // labels: false for none. Or squares, {net: [[0, 1, 0], [1, 1, 1], [0, 1, 0], [0, 1, 0]]}: 1 where a square is.
  function net(figure, rich, say) {
    var d = new Drawing(say.marked), unit = say(figure.unit), said = [], kind = figure.net, words = [], folds = [], TURN = Math.PI / 180, u, text;
    function label(value) {
      var one = say(value);
      one = sized(value) === null ? one : one + (unit ? " " + unit : "");
      said.push(one);
      return one;
    }
    function write(value, x, y, sideX, sideY) {
      if (figure.labels === false || value === undefined) { return; }
      var one = label(value);
      words.push([one, x + (sideX || 0) * (8 + wideOf(one) / 2), y + (sideY || 0) * (8 + halfOf(one))]);
    }
    function size(value, left) { var n = sized(value); return n === null ? left : n; }
    function usual(values) {
      var known = values.map(sized).filter(function (n) { return n !== null; });
      return known.length ? known.reduce(function (sum, n) { return sum + n; }, 0) / known.length : 1;
    }
    function fold(a, b) { folds.push([a, b]); }
    function done() {
      // A fold is a dashed line over the edge two faces share.
      folds.forEach(function (one) { d.line("fold-under", one[0][0], one[0][1], one[1][0], one[1][1]); d.line("fold", one[0][0], one[0][1], one[1][0], one[1][1]); });
      d.parts.push('<g class="over">');
      words.forEach(function (word) { d.text(word[0], word[1], word[2]); });
      d.parts.push("</g>");
      return d.done("net", "net" + (typeof kind === "string" ? ": " + kind : "") + (said.length ? ", " + said.join(", ") : ""));
    }
    function rect(x, y, wide, high) { d.rect("net-face", x, y, wide, high); }
    if (Array.isArray(kind)) {
      var grid = kind.filter(Array.isArray), most = Math.max(grid.length, Math.max.apply(null, grid.map(function (row) { return row.length; }).concat(1))), s = Math.min(36, 220 / most);
      grid.forEach(function (row, r) {
        row.forEach(function (n, c) {
          if (!n) { return; }
          rect(c * s, r * s, s, s);
          if (row[c + 1]) { fold([(c + 1) * s, r * s], [(c + 1) * s, (r + 1) * s]); }
          if (grid[r + 1] && grid[r + 1][c]) { fold([c * s, (r + 1) * s], [(c + 1) * s, (r + 1) * s]); }
        });
      });
      if (d.left === Infinity) { d.room(0, 0).room(40, 40); }
      return done();
    }
    if (kind === "box" || kind === "cube") {
      var edges = kind === "cube" ? [figure.edge, figure.edge, figure.edge] : [].concat(figure.edges), mean = usual(edges);
      var L = size(edges[0], mean), W = size(edges[1], mean), H = size(edges[2], mean);
      u = Math.min(230 / (2 * L + 2 * W), 210 / (H + 2 * W));
      // roomy: the sheet has the whole page for it (web/pages.js), so it is drawn across the page, as tall as 330.
      if (figure.roomy) { u = Math.max(u, Math.min(600 / (2 * L + 2 * W), 330 / (H + 2 * W))); }
      L *= u; W *= u; H *= u;
      // The four sides in a row, with the top over the first and the bottom under it.
      [[0, L], [L, W], [L + W, L], [2 * L + W, W]].forEach(function (side, i) { rect(side[0], 0, side[1], H); if (i) { fold([side[0], 0], [side[0], H]); } });
      rect(0, -W, L, W); rect(0, H, L, W);
      fold([0, 0], [L, 0]); fold([0, H], [L, H]);
      write(edges[0], L / 2, -W, 0, -1);
      if (kind === "box") { write(edges[1], 0, -W / 2, -1, 0); write(edges[2], 0, H / 2, -1, 0); }
      return done();
    }
    if (kind === "cylinder") {
      var R = size(figure.radius, size(figure.height, 2) / 2), high = size(figure.height, R * 2), round = 2 * Math.PI * R;
      u = Math.min(250 / round, 210 / (high + 4 * R));
      R *= u; high *= u; round *= u;
      rect(0, 0, round, high);
      d.circle("net-face", round / 2, -R, R); d.circle("net-face", round / 2, high + R, R);
      if (figure.labels !== false && figure.radius !== undefined) { d.line("edge", round / 2, -R, round / 2 + R, -R); d.circle("dot", round / 2, -R, 2.2); }
      // The radius is named inside its circle where there is room, and past the end of its line where there is not.
      if (figure.radius !== undefined && figure.labels !== false) {
        text = say(figure.radius) + (unit && sized(figure.radius) !== null ? " " + unit : "");
        if (wideOf(text) + 12 <= R && halfOf(text) + 8 <= R / 2) { write(figure.radius, round / 2 + R / 2, -R, 0, -1); }
        else { write(figure.radius, round / 2 + R, -R, 1, 0); }
      }
      write(figure.height, 0, high / 2, -1, 0);
      // The long side is measured from end to end inside the rectangle, where neither circle is in the way.
      if (figure.around !== undefined && figure.labels !== false && high >= 56) {
        text = say(figure.around) + (unit && sized(figure.around) !== null ? " " + unit : "");
        var gap = wideOf(text) / 2 + 6, level = 10 + halfOf(text);
        [[5, round / 2 - gap, 5], [round - 5, round / 2 + gap, -5]].forEach(function (arm) {
          d.line("measure", arm[0], level, arm[1], level);
          d.shape("arrow", [[arm[0] - arm[2] * 0.6, level], [arm[0] + arm[2], level - 3.5], [arm[0] + arm[2], level + 3.5]]);
        });
        write(figure.around, round / 2, level, 0, 0);
      } else { write(figure.around, round * 0.84, 0, 0, -1); }
      return done();
    }
    if (kind === "cone") {
      var slant = size(figure.slant, size(figure.radius, 1) * 2.5), base = Math.min(size(figure.radius, slant / 2.5), slant * 0.98), wide = Math.PI * base / slant;
      u = 200 / Math.max(2 * slant, slant + 2 * base);
      slant *= u; base *= u;
      // The side opens out to a part of a circle about the tip, as wide as the rim of the base is long.
      var from = [-slant * Math.sin(wide), slant * Math.cos(wide)], to = [slant * Math.sin(wide), slant * Math.cos(wide)];
      d.parts.push('<path class="net-face" d="M0 0 L' + r(from[0]) + " " + r(from[1]) + " A" + r(slant) + " " + r(slant) + " 0 " + (wide > Math.PI / 2 ? 1 : 0) + " 0 " + r(to[0]) + " " + r(to[1]) + ' Z"/>');
      d.room(0, 0).room(from[0], from[1]).room(to[0], to[1]).room(0, slant);
      if (wide > Math.PI / 2) { d.room(-slant, 0).room(slant, 0); }
      if (wide > Math.PI) { d.room(0, -slant); }
      d.circle("net-face", 0, slant + base, base);
      if (figure.labels !== false && figure.radius !== undefined) { d.line("edge", 0, slant + base, base, slant + base); d.circle("dot", 0, slant + base, 2.2); }
      write(figure.radius, base / 2, slant + base, 0, 1);
      if (figure.labels !== false && figure.slant !== undefined) {
        text = label(figure.slant);
        words.push([text, from[0] / 2 - Math.cos(wide) * (8 + wideOf(text) / 2), from[1] / 2 - Math.sin(wide) * (8 + halfOf(text))]);
      }
      return done();
    }
    if (kind === "pyramid") {
      var n = figure.sides === undefined ? 4 : figure.sides, own = Array.isArray(figure.base), given = [].concat(figure.base, figure.slant);
      var front = size(own ? figure.base[0] : figure.base, usual(given)), deep = own ? size(figure.base[1], front) : front, ring = [], slants = [].concat(figure.slant === undefined ? [] : figure.slant);
      if (n === 4) { ring = [[-front / 2, deep / 2], [front / 2, deep / 2], [front / 2, -deep / 2], [-front / 2, -deep / 2]]; }
      else {
        var reach = front / (2 * Math.sin(Math.PI / n));
        for (var i = 0; i < n; i++) { var turn = Math.PI / 2 + Math.PI / n - 2 * Math.PI * i / n; ring.push([reach * Math.cos(turn), reach * Math.sin(turn)]); }
      }
      var tips = ring.map(function (a, i) {
        var b = ring[(i + 1) % n], mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], long = Math.hypot(mid[0], mid[1]) || 1;
        // The first side is the front one. On a base that is not square, the faces at the sides have the second slant height.
        var far = size(slants[n === 4 && own && i % 2 === 1 && slants.length > 1 ? 1 : 0], Math.max(front, deep) * 0.9);
        return { mid: mid, tip: [mid[0] + mid[0] / long * far, mid[1] + mid[1] / long * far] };
      });
      var most = Math.max.apply(null, tips.map(function (one) { return Math.max(Math.abs(one.tip[0]), Math.abs(one.tip[1])); }));
      u = 110 / most;
      function at(p) { return [p[0] * u, p[1] * u]; }
      ring.forEach(function (a, i) { d.shape("net-face", [at(a), at(ring[(i + 1) % n]), at(tips[i].tip)]); fold(at(a), at(ring[(i + 1) % n])); });
      d.shape("net-face", ring.map(at));
      write(own ? figure.base[0] : figure.base, 0, at(ring[0])[1], 0, -1);
      if (own) { write(figure.base[1], at(ring[1])[0], 0, -1, 0); }
      slants.slice(0, own ? 2 : 1).forEach(function (slant, which) {
        if (figure.labels === false) { return; }
        var one = tips[which], a = at(one.mid), b = at(one.tip);
        d.line("slant", a[0], a[1], b[0], b[1]);
        text = label(slant);
        // Beside the line near the fold, where the face is wide enough to hold it clear of its edge. Where it is not,
        // outside the face, with a thin line to the height it names.
        var half = Math.hypot(at(ring[which])[0] - a[0], at(ring[which])[1] - a[1]);
        var needs = which ? 8 + 2 * halfOf(text) : 8 + wideOf(text), low = which ? halfOf(text) : wideOf(text) / 2, thick = which ? wideOf(text) / 2 : halfOf(text);
        var along = Math.hypot(b[0] - a[0], b[1] - a[1]), share = 0.3;
        // The face narrows from the fold to the tip, so the end of the label nearer the tip decides.
        if (needs + 4 <= half * (1 - share - thick / along)) {
          words.push([text, a[0] + (b[0] - a[0]) * share + (which ? 0 : 8 + low), a[1] + (b[1] - a[1]) * share - (which ? 8 + low : 0)]);
        } else {
          share = 0.62;
          var from = [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share], clear = half * (1 - share + thick / along) + 10;
          d.line("lead", from[0], from[1], from[0] + (which ? 0 : clear - 2), from[1] - (which ? clear - 2 : 0));
          words.push([text, from[0] + (which ? 0 : clear + low), from[1] - (which ? clear + low : 0)]);
        }
      });
      return done();
    }
    // A prism on a triangle: its three sides in a row, as long as the prism, with a triangle at each end of the first.
    var sides = Array.isArray(figure.triangle) ? figure.triangle : [], mean3 = usual(sides);
    var a = size(sides[0], mean3), b = size(sides[1], mean3), c = size(sides[2], mean3), long = size(figure.length, (a + b + c) / 2);
    if (a + b <= c || a + c <= b || b + c <= a) { b = c = a; }
    var x = (a * a + c * c - b * b) / (2 * a), y = Math.sqrt(Math.max(0, c * c - x * x));
    u = Math.min(240 / (a + b + c), 210 / (long + 2 * y));
    a *= u; b *= u; c *= u; long *= u; x *= u; y *= u;
    [[0, a], [a, b], [a + b, c]].forEach(function (side, i) { rect(side[0], 0, side[1], long); if (i) { fold([side[0], 0], [side[0], long]); } });
    d.shape("net-face", [[0, 0], [a, 0], [x, -y]]); d.shape("net-face", [[0, long], [a, long], [x, long + y]]);
    fold([0, 0], [a, 0]); fold([0, long], [a, long]);
    // Each side of the triangle is written on the face that is as wide as it, along the foot of the face.
    write(sides[0], a / 2, long, 0, -1); write(sides[1], a + b / 2, long, 0, -1); write(sides[2], a + b + c / 2, long, 0, -1);
    write(figure.length, a + b + c, long / 2, 1, 0);
    return done();
  }

  // Tiles set side by side: {tiles: [{tile: "hexagon"}, {tile: "triangle", join: [1, 2]}], show, loose}. The engine
  // sets each where the picture says and works out the outline of the shape they make. show = "outline" draws the
  // outline alone, the puzzle, and show = "lines" the tiles with no colour.
  function tiles(figure, rich, say) {
    var d = new Drawing(say.marked), made = { tiles: [], outline: null };
    try { made = Core.tiles(figure); } catch (error) { made = { tiles: [], outline: null }; }
    var all = [].concat.apply([], made.tiles.map(function (tile) { return tile.corners; }));
    if (!all.length) { d.room(0, 0).room(40, 40); return d.done("tiles", "tiles"); }
    var xs = all.map(function (p) { return p[0]; }), ys = all.map(function (p) { return p[1]; }), left = Math.min.apply(null, xs), low = Math.min.apply(null, ys);
    var u = Math.min(46, 240 / Math.max(Math.max.apply(null, xs) - left, 1e-9), 220 / Math.max(Math.max.apply(null, ys) - low, 1e-9));
    function at(p) { return [(p[0] - left) * u, -(p[1] - low) * u]; }
    if (figure.show === "outline" && made.outline) { d.shape("tile bare", made.outline.map(at)); return d.done("tiles", "a shape to make from tiles"); }
    made.tiles.forEach(function (tile) {
      d.shape(figure.show === "lines" || figure.show === "outline" ? "tile bare" : "tile" + (has(COLOURS, tile.colour) ? " c-" + tile.colour : ""), tile.corners.map(at));
    });
    return d.done("tiles", figure.show === "lines" || figure.show === "outline" ? "a shape made of tiles" : made.tiles.map(function (tile) { return tile.tile; }).join(", "));
  }

  // A solid on a region of the floor, whose every slice across is one shape: {solid: "slices", between: ["sqrt(x)",
  // 0], from: 0, to: 4, slice: "square"}. The region lies flat, and slices stand on it from one end to the other,
  // each as wide as the region is there.
  function slicedSolid(figure, rich, say) {
    var d = new Drawing(say.marked), between = Array.isArray(figure.between) ? figure.between : [], over = drawnFn(between[0], "x"), under = drawnFn(between[1], "x");
    var from, to, n, cuts = [], rim = [[], []];
    try { from = plotted(figure.from); to = plotted(figure.to); } catch (error) { from = to = NaN; }
    function spanAt(x) {
      var one = over(x), other = under(x);
      return isFinite(one) && isFinite(other) ? [Math.min(one, other), Math.max(one, other)] : null;
    }
    if (!over || !under || !(to > from)) { d.room(0, 0).room(40, 40); return d.done("solid", "slices"); }
    var ROOT = Math.sqrt(3) / 2, tall = { square: 1, semicircle: 0.5, triangle: ROOT, "right triangle": 1 }[figure.slice] || 1, low = Infinity, high = -Infinity, top = 0;
    for (n = 0; n <= 60; n++) {
      var x = from + (to - from) * n / 60, span = spanAt(x);
      if (!span) { continue; }
      low = Math.min(low, span[0]); high = Math.max(high, span[1]); top = Math.max(top, (span[1] - span[0]) * tall);
      rim[0].push([x, span[1]]); rim[1].push([x, span[0]]);
    }
    if (rim[0].length < 2 || !(high > low)) { d.room(0, 0).room(40, 40); return d.done("solid", "slices"); }
    var u = Math.min(230 / ((to - from) + (high - low) * SLOPE[0]), 200 / (top + (high - low) * SLOPE[1]));
    // A place on the floor is [x, y], and up from it is how high: y runs back, as the depth of every solid does.
    function at(x, y, up) { return [(x - from + (y - low) * SLOPE[0]) * u, -(up + (y - low) * SLOPE[1]) * u]; }
    d.shape("plane", rim[0].concat(rim[1].slice().reverse()).map(function (p) { return at(p[0], p[1], 0); }));
    for (n = 0; n <= 8; n++) {
      var here = from + (to - from) * n / 8, ends = spanAt(here);
      if (!ends || ends[1] - ends[0] < (high - low) / 200) { continue; }
      var a = ends[0], b = ends[1], side = b - a, shape = [];
      if (figure.slice === "semicircle") { for (var k = 0; k <= 24; k++) { var t = Math.PI * k / 24; shape.push(at(here, (a + b) / 2 - side / 2 * Math.cos(t), side / 2 * Math.sin(t))); } }
      else if (figure.slice === "triangle") { shape = [at(here, a, 0), at(here, b, 0), at(here, (a + b) / 2, side * ROOT)]; }
      else if (figure.slice === "right triangle") { shape = [at(here, a, 0), at(here, b, 0), at(here, a, side)]; }
      else { shape = [at(here, a, 0), at(here, b, 0), at(here, b, side), at(here, a, side)]; }
      cuts.push(shape);
    }
    // From the left to the right, each slice stands in front of the one before it.
    cuts.forEach(function (shape) { d.shape("cut", shape); });
    return d.done("solid", "slices: " + (typeof figure.slice === "string" ? figure.slice : "square"));
  }

  // A diagram built from its points: {geometry: [step, ...], to_scale}. The engine works out where each point is
  // and what is drawn through it (KitCore.geometry). Here it is drawn at one scale, with each point's name set
  // where no line runs, and each label beside what it measures.
  function geometry(figure, rich, say) {
    var d = new Drawing(say.marked), read = Core.geometry(figure), parts = read.parts, points = read.points, TURN = Math.PI / 180;
    var xs = [], ys = [], said = [], boxes = [];
    function reach(p) { xs.push(p[0]); ys.push(p[1]); }
    function round(at, radius, from, sweep, each) {
      for (var k = 0; k <= 24; k++) { each([at[0] + radius * Math.cos(from + sweep * k / 24), at[1] + radius * Math.sin(from + sweep * k / 24)]); }
    }
    parts.forEach(function (part) {
      if (part.corners) { part.corners.forEach(reach); }
      if (part.a) { reach(part.a); reach(part.b); }
      if (part.kind === "circle") { round(part.at, part.radius, 0, 2 * Math.PI, reach); }
      if (part.kind === "arc" || part.kind === "sector") { round(part.at, part.radius, part.from, part.sweep, reach); }
      if (part.kind !== "arc" && part.at) { reach(part.at); }
    });
    if (!xs.length) { d.room(0, 0).room(40, 40); return d.done("geometry", ""); }
    var left = Math.min.apply(null, xs), right = Math.max.apply(null, xs), low = Math.min.apply(null, ys), high = Math.max.apply(null, ys);
    var u = Math.min(240 / Math.max(right - left, 1e-9), 200 / Math.max(high - low, 1e-9));
    if (!isFinite(u) || u > 1e9) { u = 40; }
    function P(p) { return [(p[0] - left) * u, (high - p[1]) * u]; }
    var middle = P([(left + right) / 2, (low + high) / 2]);
    function path(css, text, more) { d.parts.push('<path class="' + css + '"' + (more || "") + ' d="' + text + '"/>'); }
    // The outline of a shape as a path: a polygon, a circle or a sector.
    function polygonPath(corners) { return corners.map(function (c, k) { var p = P(c); d.room(p[0], p[1]); return (k ? "L" : "M") + r(p[0]) + " " + r(p[1]); }).join(" ") + " Z"; }
    function circlePath(at, radius) {
      var c = P(at), R = radius * u;
      d.room(c[0] - R, c[1] - R).room(c[0] + R, c[1] + R);
      return "M" + r(c[0] - R) + " " + r(c[1]) + " A" + r(R) + " " + r(R) + " 0 1 0 " + r(c[0] + R) + " " + r(c[1]) + " A" + r(R) + " " + r(R) + " 0 1 0 " + r(c[0] - R) + " " + r(c[1]) + " Z";
    }
    function arcPath(at, radius, from, sweep) {
      var c = P(at), R = radius * u, a = [c[0] + R * Math.cos(from), c[1] - R * Math.sin(from)], b = [c[0] + R * Math.cos(from + sweep), c[1] - R * Math.sin(from + sweep)];
      round(at, radius, from, sweep, function (p) { var q = P(p); d.room(q[0], q[1]); });
      if (sweep >= 2 * Math.PI - 1e-9) { return circlePath(at, radius).replace(/ Z$/, ""); }
      return "M" + r(a[0]) + " " + r(a[1]) + " A" + r(R) + " " + r(R) + " 0 " + (sweep > Math.PI ? 1 : 0) + " 0 " + r(b[0]) + " " + r(b[1]);
    }
    function sectorPath(part) { var c = P(part.at); return "M" + r(c[0]) + " " + r(c[1]) + " L" + arcPath(part.at, part.radius, part.from, part.sweep).slice(1) + " Z"; }
    function outlineOf(part) { return part.kind === "outline" ? polygonPath(part.corners) : part.kind === "circle" ? circlePath(part.at, part.radius) : sectorPath(part); }
    function holeOf(hole) { return hole.circle ? circlePath([hole.circle[0], hole.circle[1]], hole.circle[2]) : polygonPath(hole.polygon); }
    var closed = parts.filter(function (part) { return part.kind === "outline" || part.kind === "circle" || part.kind === "sector"; });
    // What is filled lies under every line, and what is cut out of it is left white.
    closed.forEach(function (part) {
      if (!part.fill) { return; }
      path(part.fill === "tint" || !has(COLOURS, part.fill) ? "region" : "filled shade c-" + part.fill, [outlineOf(part)].concat((part.less || []).map(holeOf)).join(" "), ' fill-rule="evenodd"');
      if (has(COLOURS, part.fill)) { d.colours[part.fill] = true; d.parts.push(textured(part.fill, d.parts[d.parts.length - 1])); }
    });
    closed.forEach(function (part) { path("stroke" + (part.dashed ? " dashed" : ""), outlineOf(part)); });
    parts.forEach(function (part) { if (part.kind === "arc") { path((part.compass ? "arc" : "stroke") + (part.dashed ? " dashed" : ""), arcPath(part.at, part.radius, part.from, part.sweep)); } });
    function head(tip, ux, uy) { d.shape("arrow", [tip, [tip[0] - 10 * ux - 4.5 * uy, tip[1] - 10 * uy + 4.5 * ux], [tip[0] - 10 * ux + 4.5 * uy, tip[1] - 10 * uy - 4.5 * ux]]); }
    // Every straight thing drawn, for a name to keep clear of: [from, to] on the page.
    var straight = [];
    closed.forEach(function (part) { if (part.kind === "outline") { part.corners.forEach(function (c, k) { straight.push([P(c), P(part.corners[(k + 1) % part.corners.length])]); }); } });
    parts.forEach(function (part) {
      if (part.kind !== "segment" && part.kind !== "ray" && part.kind !== "line") { return; }
      var a = P(part.a), b = P(part.b), far = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / far, uy = (b[1] - a[1]) / far, OVER = 26;
      if (part.kind !== "segment") { b = [b[0] + OVER * ux, b[1] + OVER * uy]; }
      if (part.kind === "line") { a = [a[0] - OVER * ux, a[1] - OVER * uy]; }
      part.ends = [a, b]; part.unit = [ux, uy];
      straight.push([a, b]);
      var from = part.kind === "line" ? [a[0] + 6 * ux, a[1] + 6 * uy] : a, to = part.kind === "segment" ? b : [b[0] - 6 * ux, b[1] - 6 * uy];
      d.line("stroke" + (part.dashed ? " dashed" : ""), from[0], from[1], to[0], to[1]);
      if (part.kind !== "segment") { head(b, ux, uy); }
      if (part.kind === "line") { head(a, -ux, -uy); }
      var mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], k, at;
      // Ticks say two segments are equal, and arrowheads that they are parallel.
      for (k = 0; k < (part.ticks || 0); k++) {
        at = (k - (part.ticks - 1) / 2) * 4.5 - (part.arrows ? 12 : 0);
        d.line("tick", mid[0] + at * ux - 5.5 * uy, mid[1] + at * uy + 5.5 * ux, mid[0] + at * ux + 5.5 * uy, mid[1] + at * uy - 5.5 * ux);
      }
      for (k = 0; k < (part.arrows || 0); k++) {
        at = (k - (part.arrows - 1) / 2) * 6 + 3 + (part.ticks ? 8 : 0);
        var tip = [mid[0] + at * ux, mid[1] + at * uy];
        d.line("tick", tip[0], tip[1], tip[0] - 7 * ux - 4.5 * uy, tip[1] - 7 * uy + 4.5 * ux);
        d.line("tick", tip[0], tip[1], tip[0] - 7 * ux + 4.5 * uy, tip[1] - 7 * uy - 4.5 * ux);
      }
    });
    // A label set down where it lies over no label before it, taking the first of the places offered that is free.
    function boxAt(text, x, y) { var wide = wideOf(text) / 2 + 2, half = halfOf(text) + 1; return [x - wide, y - half, x + wide, y + half]; }
    function crowded(box) { return boxes.some(function (b) { return box[0] < b[2] && b[0] < box[2] && box[1] < b[3] && b[1] < box[3]; }); }
    function crossed(box) {
      return straight.filter(function (run) {
        // Whether the run passes through the box: sampled along its length.
        for (var k = 0; k <= 40; k++) {
          var x = run[0][0] + (run[1][0] - run[0][0]) * k / 40, y = run[0][1] + (run[1][1] - run[0][1]) * k / 40;
          if (x > box[0] && x < box[2] && y > box[1] && y < box[3]) { return true; }
        }
        return false;
      }).length;
    }
    // Whether a place on the page lies inside a shape that is drawn: a label of a side goes outside its shape.
    function within(place) {
      return closed.some(function (part) {
        if (part.kind !== "outline") { var c = P(part.at); return part.kind === "circle" && Math.hypot(place[0] - c[0], place[1] - c[1]) < part.radius * u; }
        var corners = part.corners.map(P), inside = false;
        corners.forEach(function (a, k) {
          var b = corners[(k + 1) % corners.length];
          if ((a[1] > place[1]) !== (b[1] > place[1]) && place[0] < a[0] + (place[1] - a[1]) * (b[0] - a[0]) / (b[1] - a[1])) { inside = !inside; }
        });
        return inside;
      });
    }
    function write(text, places, outside) {
      var best = null;
      places.forEach(function (place, k) {
        var box = boxAt(text, place[0], place[1]), cost = (crowded(box) ? 10 : 0) + crossed(box) * 3 + k * 0.5 + (outside && within(place) ? 2 : 0);
        if (!best || cost < best.cost) { best = { at: place, box: box, cost: cost }; }
      });
      boxes.push(best.box);
      d.text(text, best.at[0], best.at[1]);
      said.push(text);
    }
    // A label beside a place, off it in a direction: far enough that the type clears the place.
    function off(at, angle, gap, text) {
      var cos = Math.cos(angle), sin = Math.sin(angle), away = gap + Math.abs(cos) * wideOf(text) / 2 + Math.abs(sin) * halfOf(text);
      return [at[0] + away * cos, at[1] - away * sin];
    }
    parts.forEach(function (part) {
      var c, k, text;
      if (part.kind === "angle") {
        c = P(part.at);
        var small = part.sweep < 32 * TURN, R = small ? 30 : part.sweep > 120 * TURN ? 15 : 20;
        for (k = 0; k < part.arcs; k++) {
          var reach = R + 4 * k;
          d.room(c[0] - reach, c[1] - reach).room(c[0] + reach, c[1] + reach);
          path("arc", "M" + r(c[0] + reach * Math.cos(part.from)) + " " + r(c[1] - reach * Math.sin(part.from)) + " A" + r(reach) + " " + r(reach) + " 0 " + (part.sweep > Math.PI ? 1 : 0) + " 0 " +
            r(c[0] + reach * Math.cos(part.from + part.sweep)) + " " + r(c[1] - reach * Math.sin(part.from + part.sweep)));
        }
        part.reach = R + 4 * (part.arcs - 1);
      }
      if (part.kind === "right") {
        c = P(part.at);
        // In a sketch the corner may not be drawn square: the mark follows the two sides as they are drawn.
        var a = [c[0] + 10 * Math.cos(part.from), c[1] - 10 * Math.sin(part.from)], b = [c[0] + 10 * Math.cos(part.from + part.sweep), c[1] - 10 * Math.sin(part.from + part.sweep)];
        path("corner", "M" + r(a[0]) + " " + r(a[1]) + " L" + r(a[0] + b[0] - c[0]) + " " + r(a[1] + b[1] - c[1]) + " L" + r(b[0]) + " " + r(b[1]));
      }
      if (part.kind === "dot") { c = P(part.at); d.circle("dot", c[0], c[1], 3); }
      if (part.kind === "circle") { c = P(part.at); d.circle("dot", c[0], c[1], 2.4); }
    });
    // Labels: what a segment measures beside its middle, on the side away from the middle of the diagram; the size
    // of an angle beyond its arc; the name of a line near its end.
    parts.forEach(function (part) {
      var text = part.label === undefined ? "" : say(part.label), c;
      if (text === "" || text === undefined) { return; }
      if (part.kind === "segment" || part.kind === "ray" || part.kind === "line") {
        var a = part.ends[0], b = part.ends[1], ux = part.unit[0], uy = part.unit[1];
        var at = part.kind === "segment" ? [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] : [b[0] - 16 * ux, b[1] - 16 * uy];
        var up = Math.atan2(ux, uy), gap = part.ticks || part.arrows ? 11 : 7;   // square to the segment, on the page
        var sides = [off(at, up, gap, text), off(at, up + Math.PI, gap, text)];
        if (Math.hypot(sides[0][0] - middle[0], sides[0][1] - middle[1]) < Math.hypot(sides[1][0] - middle[0], sides[1][1] - middle[1])) { sides.reverse(); }
        write(text, sides, true);
      }
      if (part.kind === "angle") {
        c = P(part.at);
        var mid = part.from + part.sweep / 2;
        // Inside the angle, beyond its arc; or, where that is taken, outside it, beyond the corner.
        // A narrow angle has room for its label only further from the corner, where its sides have spread.
        var spread = part.sweep < 60 * TURN ? Math.min(90, (halfOf(text) + 5) / Math.tan(part.sweep / 2)) : 0;
        write(text, [off(c, mid, Math.max(part.reach + 5, spread), text), off(c, mid, part.reach + 16, text), off(c, mid + Math.PI, 9, text)]);
      }
      if (part.kind === "text") { c = P(part.at); write(text, [c]); }
    });
    // Names: each capital beside its point, in the widest gap between the lines that meet there.
    Object.keys(points).forEach(function (name) {
      if (!/^[A-Z]/.test(name)) { return; }
      var p = P(points[name]), ways = [], touched = false;
      function near(q) { return Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.5; }
      straight.forEach(function (run) {
        var a = run[0], b = run[1], far = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        if (near(a)) { ways.push(Math.atan2(-(b[1] - a[1]), b[0] - a[0])); touched = true; return; }
        if (near(b)) { ways.push(Math.atan2(-(a[1] - b[1]), a[0] - b[0])); touched = true; return; }
        var t = ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / (far * far), gap = Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) / far;
        if (t > 0 && t < 1 && gap < 0.5) { ways.push(Math.atan2(-(b[1] - a[1]), b[0] - a[0]), Math.atan2(b[1] - a[1], -(b[0] - a[0]))); touched = true; }
      });
      parts.forEach(function (part) {
        if (part.kind !== "circle" && part.kind !== "arc" && part.kind !== "sector" && part.kind !== "dot" && part.kind !== "angle" && part.kind !== "right") { return; }
        var c = P(part.at);
        if (near(c)) {
          touched = true;
          if (part.kind === "angle") { ways.push(part.from + part.sweep / 2); }
          if (part.kind === "right") { ways.push(part.from + part.sweep / 2); }
          return;
        }
        if (part.kind === "dot" || part.kind === "angle" || part.kind === "right") { return; }
        // On a circle or an arc, the curve runs both ways along its tangent.
        if (Math.abs(Math.hypot(c[0] - p[0], c[1] - p[1]) - part.radius * u) < 0.5) {
          var out = Math.atan2(-(p[1] - c[1]), p[0] - c[0]);
          ways.push(out + Math.PI / 2, out - Math.PI / 2, out + Math.PI);
          touched = true;
        }
      });
      if (!touched) { return; }
      var text = name, tries = [];
      if (!ways.length) { tries = [45, 135, -45, -135].map(function (deg) { return deg * TURN; }); }
      else {
        var sorted = ways.map(function (w) { return ((w % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI); }).sort(function (x, y) { return x - y; });
        var gaps = sorted.map(function (w, k) { var next = k + 1 < sorted.length ? sorted[k + 1] : sorted[0] + 2 * Math.PI; return { mid: w + (next - w) / 2, wide: next - w }; });
        gaps.sort(function (x, y) { return y.wide - x.wide; });
        // The middle of the widest gap, then to either side of the middle, then the next gaps.
        var widest = gaps[0];
        tries = [widest.mid].concat(widest.wide > 100 * TURN ? [widest.mid - widest.wide / 4, widest.mid + widest.wide / 4] : [], gaps.slice(1, 3).map(function (gap) { return gap.mid; }));
      }
      write(text, tries.map(function (angle) { return off(p, angle, 7, text); }));
    });
    return d.done("geometry", said.join(", "));
  }

  // ---- Diagrams of structure: a network, sets, chips and tiles, a tree, a mapping, a machine, a circuit, bricks ----
  // Each is set out by the engine (web/core.js) from what the pack gives, the same roads, branches and rules a
  // check reads, and drawn here.
  var Diagram = Core.diagram;

  // A picture with nothing the kit can draw in it: room for the note the checker gives.
  function nothing(kind) { var d = new Drawing(); d.room(0, 0).room(60, 30); return d.done(kind, ""); }
  // A line from a to b with an arrowhead at b.
  function arrowTo(d, css, a, b, head) {
    var dx = b[0] - a[0], dy = b[1] - a[1], long = Math.sqrt(dx * dx + dy * dy) || 1, ux = dx / long, uy = dy / long;
    d.line(css, a[0], a[1], b[0] - 6 * ux, b[1] - 6 * uy);
    d.shape(head || "arrow", [b, [b[0] - 10 * ux - 4.5 * uy, b[1] - 10 * uy + 4.5 * ux], [b[0] - 10 * ux + 4.5 * uy, b[1] - 10 * uy - 4.5 * ux]]);
  }
  // A label on a white patch, so that a line under it does not run through it.
  function patched(d, label, x, y) {
    var wide = wideOf(drawn(label)), half = halfOf(drawn(label));
    d.rect("patch", x - wide / 2 - 3, y - half - 1, wide + 6, 2 * half + 2);
    d.text(label, x, y);
  }
  // How far a point is from the stretch between two others.
  function awayFrom(p, a, b) {
    var dx = b[0] - a[0], dy = b[1] - a[1], long = dx * dx + dy * dy;
    var along = long ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / long)) : 0;
    return Math.sqrt(Math.pow(p[0] - a[0] - along * dx, 2) + Math.pow(p[1] - a[1] - along * dy, 2));
  }

  // A network: {network: ["AB 4", "BC 2", "AC 5"], places, arrows, weights, highlight, shortest}. Places joined by
  // roads, each road with its length on it. A place with a short name is a circle with the name in it, and one
  // with a longer name a dot with the name beside it. A marked road is drawn heavy.
  function network(figure, rich, say) {
    var d = new Drawing(say.marked), net = Diagram.network(figure), places = net.places, at = {};
    if (!places.length) { return nothing("network"); }
    if (net.jobs) { return jobNetwork(d, net, say); }
    var size = places.length > 8 ? 300 : places.length > 5 ? 250 : 200;
    var short = places.every(function (place) { return plainWide(drawn(place.name)) <= 22; }), R = short ? 15 : 5;
    places.forEach(function (place) { at[place.name] = [place.x * size, (1 - place.y) * size]; });
    var lines = net.roads.map(function (road) {
      var a = at[road.a], b = at[road.b], dx = b[0] - a[0], dy = b[1] - a[1], long = Math.sqrt(dx * dx + dy * dy) || 1, ux = dx / long, uy = dy / long;
      return { road: road, a: [a[0] + ux * R, a[1] + uy * R], b: [b[0] - ux * R, b[1] - uy * R] };
    });
    lines.forEach(function (one) {
      var css = one.road.marked ? "heavy" : "road";
      if (net.arrows) { arrowTo(d, css, one.a, one.b, one.road.marked ? "heavy-head" : "arrow"); } else { d.line(css, one.a[0], one.a[1], one.b[0], one.b[1]); }
    });
    // A road's length is written on it, at the place along it that is clearest of the other roads and lengths.
    var busy = places.map(function (place) { return at[place.name]; });
    lines.forEach(function (one, n) {
      if (one.road.label === "") { return; }
      var best = null, least = Infinity;
      [0.5, 0.4, 0.6, 0.31, 0.69].forEach(function (t) {
        var p = [one.a[0] + (one.b[0] - one.a[0]) * t, one.a[1] + (one.b[1] - one.a[1]) * t], bad = 0;
        lines.forEach(function (other, k) { if (k !== n && awayFrom(p, other.a, other.b) < 13) { bad += 1; } });
        busy.forEach(function (q) { if (Math.sqrt(Math.pow(q[0] - p[0], 2) + Math.pow(q[1] - p[1], 2)) < 22) { bad += 1; } });
        if (bad < least) { least = bad; best = p; }
      });
      busy.push(best);
      patched(d, one.road.label, best[0], best[1]);
    });
    var cx = sum(places.map(function (place) { return at[place.name][0]; })) / places.length, cy = sum(places.map(function (place) { return at[place.name][1]; })) / places.length;
    places.forEach(function (place) {
      var p = at[place.name], name = say(place.name);
      if (short) { d.circle("bond", p[0], p[1], R); d.text(name, p[0], p[1]); return; }
      d.circle("dot", p[0], p[1], R);
      // The name stands on the side away from the middle of the network, clear of the roads that leave the place.
      var dx = p[0] - cx, dy = p[1] - cy, long = Math.sqrt(dx * dx + dy * dy);
      if (long < 1) { dx = 0; dy = -1; long = 1; }
      d.text(name, p[0] + dx / long * (plainWide(drawn(name)) / 2 + 12), p[1] + dy / long * 21);
    });
    return d.done("network", places.map(function (place) { return place.name; }).join(", ") + ": " + net.roads.map(function (road) { return road.a + "–" + road.b + (road.label ? " " + road.label : ""); }).join(", "));
  }
  // A project as a network: a box for each job with its name over its time, and an arrow to it from each job it
  // waits on. The jobs that set the least time for them all are drawn heavy where the pack asks.
  function jobNetwork(d, net, say) {
    var wide = Math.max.apply(null, [56].concat(net.places.map(function (job) { return plainWide(drawn(job.name)) + 18; }))), pitch = wide + 52, row = 62, at = {};
    net.places.forEach(function (job) { at[job.name] = [job.x * pitch, -job.y * row]; });
    net.roads.forEach(function (road) {
      var a = at[road.a], b = at[road.b], from = [a[0] + wide / 2, a[1]], to = [b[0] - wide / 2, b[1]];
      var css = road.marked ? "heavy" : "road", head = road.marked ? "heavy-head" : "arrow";
      if (!road.bend) { arrowTo(d, css, from, to, head); return; }
      // Round the box in its way: a curve that passes between the rows.
      var middle = (from[1] + to[1]) / 2, cx = (from[0] + to[0]) / 2, cy = middle + (middle <= 0 ? -1 : 1) * row;
      var dx = to[0] - cx, dy = to[1] - cy, long = Math.sqrt(dx * dx + dy * dy) || 1, ux = dx / long, uy = dy / long;
      d.room(cx, (cy + middle) / 2);
      d.parts.push('<path class="' + css + '" d="M ' + r(from[0]) + " " + r(from[1]) + " Q " + r(cx) + " " + r(cy) + " " + r(to[0] - 6 * ux) + " " + r(to[1] - 6 * uy) + '"/>');
      d.shape(head, [to, [to[0] - 10 * ux - 4.5 * uy, to[1] - 10 * uy + 4.5 * ux], [to[0] - 10 * ux + 4.5 * uy, to[1] - 10 * uy - 4.5 * ux]]);
    });
    net.places.forEach(function (job) {
      var p = at[job.name];
      d.rect("bond" + (job.critical ? " critical" : ""), p[0] - wide / 2, p[1] - 22, wide, 44, 6);
      d.text(say(job.name), p[0], p[1] - 10);
      d.line("rule", p[0] - wide / 2, p[1], p[0] + wide / 2, p[1]);
      d.text(job.time, p[0], p[1] + 11);
    });
    return d.done("network", net.places.map(function (job) { return job.name + " " + job.time; }).join(", "));
  }

  // Where a Venn diagram of two sets, and of three, has its circles, the names of its sets and what each part holds.
  var VENN = {
    2: { R: 78, at: [[-48, 0], [48, 0]], names: [[-80, -94], [80, -94]], none: [0, 100], wide: { A: 70, B: 70, AB: 50, none: 190 },
      spots: { A: [-86, 0], B: [86, 0], AB: [0, 0] } },
    3: { R: 82, at: [[-50, -30], [50, -30], [0, 56]], names: [[-84, -128], [84, -128], [0, 154]], none: [118, 120], wide: { A: 62, B: 62, C: 70, AB: 44, AC: 40, BC: 40, ABC: 40, none: 70 },
      spots: { A: [-82, -48], B: [82, -48], C: [0, 94], AB: [0, -64], AC: [-54, 30], BC: [54, 30], ABC: [0, -2] } } };
  // The outline of one part of a Venn diagram: the arcs of the circles round it, joined end to end. within says,
  // for each circle, whether the part lies in it.
  function vennPart(centres, R, within) {
    var arcs = [], turn = 2 * Math.PI;
    centres.forEach(function (c, i) {
      var cuts = [];
      centres.forEach(function (o, j) {
        if (j === i) { return; }
        var dx = o[0] - c[0], dy = o[1] - c[1], toward = Math.atan2(dy, dx), half = Math.acos(Math.sqrt(dx * dx + dy * dy) / (2 * R));
        cuts.push(toward - half, toward + half);
      });
      cuts = cuts.map(function (a) { return ((a % turn) + turn) % turn; }).sort(function (a, b) { return a - b; });
      cuts.forEach(function (from, n) {
        var to = n + 1 < cuts.length ? cuts[n + 1] : cuts[0] + turn, mid = (from + to) / 2, m = [c[0] + R * Math.cos(mid), c[1] + R * Math.sin(mid)];
        var fits = centres.every(function (o, j) { return j === i || (Math.sqrt(Math.pow(m[0] - o[0], 2) + Math.pow(m[1] - o[1], 2)) < R) === within[j]; });
        if (fits) { arcs.push({ from: [c[0] + R * Math.cos(from), c[1] + R * Math.sin(from)], to: [c[0] + R * Math.cos(to), c[1] + R * Math.sin(to)], large: to - from > Math.PI ? 1 : 0 }); }
      });
    });
    if (!arcs.length) { return ""; }
    function near(p, q) { return Math.abs(p[0] - q[0]) < 0.5 && Math.abs(p[1] - q[1]) < 0.5; }
    var first = arcs.shift(), end = first.to, path = "M " + r(first.from[0]) + " " + r(first.from[1]) + " A " + R + " " + R + " 0 " + first.large + " 1 " + r(end[0]) + " " + r(end[1]);
    while (arcs.length) {
      var next = -1, back = false;
      arcs.forEach(function (arc, n) { if (next < 0 && near(arc.from, end)) { next = n; back = false; } else if (next < 0 && near(arc.to, end)) { next = n; back = true; } });
      if (next < 0) { break; }
      var arc = arcs.splice(next, 1)[0];
      end = back ? arc.from : arc.to;
      path += " A " + R + " " + R + " 0 " + arc.large + " " + (back ? 0 : 1) + " " + r(end[0]) + " " + r(end[1]);
    }
    return path + " Z";
  }
  // Words set in lines no wider than the room there is, centred on (x, y).
  function wrapped(d, words, x, y, room) {
    var lines = [], line = "";
    words.forEach(function (word, n) {
      var more = line === "" ? word : line + ", " + word;
      if (line !== "" && plainWide(drawn(more)) > room) { lines.push(line + ","); line = word; } else { line = more; }
    });
    if (line !== "") { lines.push(line); }
    lines.forEach(function (text, n) { d.text(text, x, y + (n - (lines.length - 1) / 2) * 18); });
  }
  // A Venn diagram: {venn: ["Soccer", "Basketball"], inside: {A: 15, AB: 7, B: 11, none: 7}, shade}. Two or three
  // circles in a box, each named, with what each part holds written in it: a number, a word, or the things in it.
  // The parts the pack shades are tinted.
  function venn(figure, rich, say) {
    var d = new Drawing(say.marked), sets = figure.venn, plan = VENN[sets.length], found = Diagram.venn(figure), inside = figure.inside || {};
    if (!plan) { return nothing("venn"); }
    var R = plan.R, names = sets.map(function (name) { return say(name); }), letters = ["A", "B", "C"], shades = [];
    names.forEach(function (name, n) { if (name !== "") { d.text(name, plan.names[n][0], plan.names[n][1]); } });
    plan.at.forEach(function (c) { d.room(c[0] - R, c[1] - R).room(c[0] + R, c[1] + R); });
    d.room(plan.none[0], plan.none[1] + 12);
    var box = [d.left - 14, d.top - 10, d.right + 14, d.bottom + 12];
    found.parts.concat("none").forEach(function (key) {
      if (!found.shaded[key]) { return; }
      var path = vennPart(plan.at, R, plan.at.map(function (c, n) { return key !== "none" && key.indexOf(letters[n]) >= 0; }));
      if (key === "none") { path += " M " + r(box[0]) + " " + r(box[1]) + " H " + r(box[2]) + " V " + r(box[3]) + " H " + r(box[0]) + " Z"; }
      shades.push('<path class="venn-on" fill-rule="evenodd" d="' + path + '"/>');
    });
    // The tint lies under the names and the circles.
    d.parts = shades.concat(d.parts);
    d.rect("frame-box", box[0], box[1], box[2] - box[0], box[3] - box[1]);
    plan.at.forEach(function (c) { d.circle("ring-set", c[0], c[1], R); });
    found.parts.concat("none").forEach(function (key) {
      if (!has(inside, key)) { return; }
      var spot = key === "none" ? plan.none : plan.spots[key], given = inside[key];
      if (Array.isArray(given)) { wrapped(d, given.map(function (one) { return say(one); }), spot[0], spot[1], plan.wide[key]); return; }
      var label = say(given);
      if (label !== "") { d.text(label, spot[0], spot[1]); }
    });
    return d.done("venn", names.join(", "));
  }

  // Chips: {chips: [4, 2], pairs}. So many positive chips in a row over so many negative ones, ten to a row. pairs
  // rings that many zero pairs, a positive chip with the negative one under it.
  function chips(figure, rich, say) {
    var d = new Drawing(say.marked), counts = [].concat(figure.chips).map(Number), plus = counts[0] || 0, minus = counts[1] || 0;
    var pairs = Math.min(Number(figure.pairs) || 0, plus, minus), pitch = 34, R = 13, n;
    function at(k, row) { return [(k % 10) * pitch, Math.floor(k / 10) * (2 * pitch + 20) + row * pitch]; }
    function chip(p, sign) { d.circle("chip" + (sign === "+" ? "" : " minus"), p[0], p[1], R); d.text(sign, p[0], p[1]); }
    for (n = 0; n < plus; n++) { chip(at(n, 0), "+"); }
    for (n = 0; n < minus; n++) { chip(at(n, 1), "−"); }
    for (n = 0; n < pairs; n++) { d.rect("ring", at(n, 0)[0] - R - 3, at(n, 0)[1] - R - 3, 2 * R + 6, pitch + 2 * R + 6, R + 3); }
    return d.done("chips", plus + " +, " + minus + " −");
  }

  // Algebra tiles: a square of the letter, a strip of it and a unit, each with its name on it and in the colour of
  // its sign. unit and long are a unit's side and the strip's length, which no whole number of units makes up.
  var TILE = { unit: 16, long: 52, gap: 4 };
  function algebraTile(d, x, y, wide, high, name, below) {
    d.rect("atile " + (below ? "t-minus" : wide !== high ? "t-strip" : wide > TILE.unit ? "t-square" : "t-one"), x, y, wide, high);
    d.small((below ? "−" : "") + name, x + wide / 2, y + high / 2);
  }
  // How wide the tiles of one expression are, set out in a row: its squares, its strips, and its units three high.
  function tileWide(group) {
    var u = TILE.unit, L = TILE.long, g = TILE.gap, kinds = [Math.abs(group.square) * (L + g), Math.abs(group.long) * (u + g), Math.ceil(Math.abs(group.unit) / 3) * (u + 2) + 2];
    kinds = kinds.filter(function (wide, n) { return [group.square, group.long, group.unit][n] !== 0; });
    return Math.max(0, sum(kinds) + (kinds.length - 1) * 2 * g - g);
  }
  function tileRow(d, group, left, top) {
    var x = left, u = TILE.unit, L = TILE.long, g = TILE.gap, n;
    for (n = 0; n < Math.abs(group.square); n++) { algebraTile(d, x, top, L, L, group.letter + "²", group.square < 0); x += L + g; }
    if (group.square) { x += 2 * g; }
    for (n = 0; n < Math.abs(group.long); n++) { algebraTile(d, x, top, u, L, group.letter, group.long < 0); x += u + g; }
    if (group.long) { x += 2 * g; }
    for (n = 0; n < Math.abs(group.unit); n++) { algebraTile(d, x + Math.floor(n / 3) * (u + 2), top + (n % 3) * (u + 2), u, u, "1", group.unit < 0); }
  }
  // Two factors as tiles along the top and down the side, and the tiles of their product in the rectangle between.
  function tileProduct(d, down, across, filled) {
    var u = TILE.unit, L = TILE.long, n;
    function parts(group) {
      var out = [];
      for (n = 0; n < Math.abs(group.long); n++) { out.push({ size: L, below: group.long < 0, letter: true }); }
      for (n = 0; n < Math.abs(group.unit); n++) { out.push({ size: u, below: group.unit < 0, letter: false }); }
      return out;
    }
    var cols = parts(across), rows = parts(down), x0 = u + 12, y0 = u + 12, x = x0, y = y0;
    cols.forEach(function (col) { algebraTile(d, x, 0, col.size, u, col.letter ? across.letter : "1", col.below); col.x = x; x += col.size + 2; });
    rows.forEach(function (row) { algebraTile(d, 0, y, u, row.size, row.letter ? down.letter : "1", row.below); row.y = y; y += row.size + 2; });
    d.line("rule", x0 - 6, 0, x0 - 6, y - 2);
    d.line("rule", 0, y0 - 6, x - 2, y0 - 6);
    if (!filled) { d.rect("blank", x0, y0, x - 2 - x0, y - 2 - y0); return; }
    rows.forEach(function (row) {
      cols.forEach(function (col) {
        var name = row.letter && col.letter ? (down.letter === across.letter ? down.letter + "²" : down.letter + across.letter) : row.letter ? down.letter : col.letter ? across.letter : "1";
        algebraTile(d, col.x, row.y, col.size, row.size, name, row.below !== col.below);
      });
    });
  }
  // {algebra_tiles: "x^2 - 3x + 4"}: the tiles of an expression. A list is several expressions, one under another.
  // as = "equation" sets two of them on the sides of a mat, and as = "product" sets two along the edges of a
  // rectangle, with the tiles of their product in it unless inside is false.
  function algebraTiles(figure, rich, say) {
    var d = new Drawing(say.marked), found = Diagram.algebraTiles(figure), groups = found.groups, L = TILE.long;
    if (!groups.length || found.notes.length) { return nothing("algebra_tiles"); }
    var label = groups.map(function (group) { return group.text; }).join(figure.as === "equation" ? " = " : ", ");
    if (figure.as === "product") { tileProduct(d, groups[0], groups[1], figure.inside !== false); return d.done("algebra_tiles", label); }
    if (figure.as === "equation") {
      var half = Math.max(tileWide(groups[0]), tileWide(groups[1]), 70) + 28;
      d.rect("bond", 0, 0, 2 * half, L + 28, 8);
      d.line("rule", half, 0, half, L + 28);
      tileRow(d, groups[0], 14, 14);
      tileRow(d, groups[1], half + 14, 14);
      d.text("=", half, -13);
      return d.done("algebra_tiles", label);
    }
    groups.forEach(function (group, n) { d.room(0, n * (L + 20)).room(1, n * (L + 20) + L); tileRow(d, group, 0, n * (L + 20)); });
    return d.done("algebra_tiles", label);
  }

  // Two columns of written things to match: {match: [["2(x + 3)", "x + x"], ["2x", "2x + 6"]], as: "text"}. A dot
  // after each thing on the left and before each on the right, and room between to draw the lines. On the key the
  // lines are drawn: the checked answer "2, 1" joins the first thing on the left to the second on the right.
  function matchText(figure, rich, say) {
    var d = new Drawing(say.marked), cols = figure.match.map(function (col) { return col.map(function (item) { return say(item); }); });
    var tall = cols[0].concat(cols[1]).some(function (label) { return FRACTION.test(drawn(label)); }) ? 46 : 38;
    var most = Math.max(cols[0].length, cols[1].length);
    function y(n, side) { return (n + (most - cols[side].length) / 2) * tall; }
    cols.forEach(function (labels, side) {
      labels.forEach(function (label, n) {
        var wide = wideOf(drawn(label)), way = side ? 1 : -1;
        d.text(label, way * (60 + wide / 2), y(n, side));
        d.circle("dot", way * 48, y(n, side), 3.4);
      });
    });
    numbersIn(say.answer).forEach(function (n, i) {
      if (i < cols[0].length && n >= 1 && n <= cols[1].length) { d.line("join", -48, y(i, 0), 48, y(n - 1, 1)); }
    });
    return d.done("match", cols[0].length + ", " + cols[1].length);
  }

  // A tree of what can happen: {tree: [{to: "R", p: "3/5", then: [...]}, {to: "B", p: "2/5"}], ends}. It grows from
  // a point on the left, a branch to each outcome with its chance on it, and on from there. ends writes the chance
  // of each whole way through at its end, which the page multiplies out.
  function tree(figure, rich, say) {
    var d = new Drawing(say.marked), found = Diagram.tree(figure), nodes = found.nodes;
    if (!nodes.length) { return nothing("tree"); }
    var labels = nodes.map(function (node) { return say(node.to); }), chances = nodes.map(function (node) { return say(node.p); });
    var shownLabels = nodes.map(function (node, n) { return figure.ends === true && node.end && node.chance ? labels[n] + ":" : labels[n]; });
    var stacked = chances.some(function (p) { return FRACTION.test(p); }), crowded = found.leaves > 8;
    var pitch = stacked ? (crowded ? 44 : 52) : (crowded ? 28 : 34), widest = [0], x = [0], depth, long = 96;
    nodes.forEach(function (node, n) { widest[node.depth] = Math.max(widest[node.depth] || 0, wideOf(drawn(shownLabels[n]))); });
    for (depth = 1; depth <= found.deep; depth++) { x[depth] = x[depth - 1] + (depth > 1 ? widest[depth - 1] + 16 : 6) + long; }
    var first = nodes.filter(function (node) { return node.parent < 0; }), start = (first[0].y + first[first.length - 1].y) / 2 * pitch;
    // The chance of a whole way is written as the chances on the branches are: in decimals where they all are.
    var decimal = nodes.every(function (node) { return node.p === "" || node.p === "?" || /^\d*\.\d+$/.test(node.p); }) && nodes.some(function (node) { return /\./.test(node.p); }), written = [];
    d.circle("dot", 0, start, 3.4);
    nodes.forEach(function (node, n) {
      var parent = node.parent < 0 ? null : nodes[node.parent];
      var from = parent ? [x[parent.depth] + wideOf(drawn(labels[node.parent])) + 8, parent.y * pitch] : [6, start], to = [x[node.depth] - 8, node.y * pitch];
      d.line("road", from[0], from[1], to[0], to[1]);
      // The chance is written three quarters of the way along, where branches from one point have drawn apart.
      if (chances[n] !== "") { written.push([chances[n], from[0] + (to[0] - from[0]) * 0.74, from[1] + (to[1] - from[1]) * 0.74]); }
    });
    written.forEach(function (one) { var wide = wideOf(drawn(one[0])), half = halfOf(drawn(one[0])); d.rect("patch", one[1] - wide / 2 - 3, one[2] - half + 1, wide + 6, 2 * half - 2); });
    written.forEach(function (one) { d.text(one[0], one[1], one[2]); });
    nodes.forEach(function (node, n) {
      d.text(shownLabels[n], x[node.depth] + wideOf(drawn(shownLabels[n])) / 2, node.y * pitch);
      if (figure.ends === true && node.end && node.chance) {
        var end = Core.show(node.chance, decimal ? "decimal" : undefined);
        d.text(end, x[node.depth] + widest[node.depth] + 10 + wideOf(end) / 2, node.y * pitch);
      }
    });
    return d.done("tree", nodes.map(function (node, n) { return labels[n] + (chances[n] ? " " + chances[n] : ""); }).join(", "));
  }

  // A factor tree: {factor_tree: 60, split, blank}. The number at the top, split in two again and again down to
  // its prime factors, each of them in a circle. blank leaves the ends empty to write in, or everything under the top.
  function factorTree(figure, rich, say) {
    var d = new Drawing(say.marked), found = Diagram.factorTree(figure), nodes = found.nodes, blank = figure.blank, row = 52;
    if (!nodes.length) { return nothing("factor_tree"); }
    var wide = Math.max.apply(null, nodes.filter(function (node) { return node.prime; }).map(function (node) { return plainWide(String(node.value)); }));
    var pitch = Math.max(44, wide + 24);
    function at(node) { return [node.x * pitch, node.depth * row]; }
    nodes.forEach(function (node) {
      if (node.parent < 0) { return; }
      var a = at(nodes[node.parent]), b = at(node), from = [a[0] + (b[0] < a[0] ? -5 : 5), a[1] + 12];
      var dx = from[0] - b[0], dy = from[1] - b[1], long = Math.sqrt(dx * dx + dy * dy) || 1;
      d.line("road", from[0], from[1], b[0] + dx / long * 18, b[1] + dy / long * 18);
    });
    nodes.forEach(function (node, n) {
      var p = at(node), label = String(node.value), hidden = n > 0 && (blank === "all" || (blank === "ends" && node.prime));
      if (node.prime) { d.circle(hidden ? "blank" : "bond", p[0], p[1], Math.max(14, plainWide(label) / 2 + 5)); }
      else if (hidden) { d.rect("blank", p[0] - 19, p[1] - 13, 38, 26, 6); }
      if (!hidden) { d.text(label, p[0], p[1]); }
    });
    return d.done("factor_tree", String(nodes[0].value));
  }

  // A mapping diagram: {mapping: [[1, 4], [2, 5], [1, 6]], names, arrows}. The inputs in one oval and the outputs
  // in another, each written once, and an arrow for each pair.
  function mapping(figure, rich, say) {
    var d = new Drawing(say.marked), found = Diagram.mapping(figure), names = figure.names || [];
    if (!found.left.length) { return nothing("mapping"); }
    var sides = [found.left, found.right].map(function (items) { return items.map(function (item) { return say(item); }); });
    var pitch = sides[0].concat(sides[1]).some(function (label) { return FRACTION.test(drawn(label)); }) ? 44 : 34;
    var wides = sides.map(function (labels) { return labels.map(function (label) { return wideOf(drawn(label)); }); });
    var rx = wides.map(function (list) { return Math.max(32, Math.max.apply(null, list) / 2 + 20); });
    var ry = Math.max(sides[0].length, sides[1].length) * pitch / 2 + 18, cx = [0, rx[0] + 124 + rx[1]];
    function y(n, side) { return (n - (sides[side].length - 1) / 2) * pitch; }
    [0, 1].forEach(function (side) {
      d.room(cx[side] - rx[side], -ry).room(cx[side] + rx[side], ry);
      d.parts.push('<ellipse class="bond" cx="' + r(cx[side]) + '" cy="0" rx="' + r(rx[side]) + '" ry="' + r(ry) + '"/>');
      sides[side].forEach(function (label, n) { d.text(label, cx[side], y(n, side)); });
      var name = say(names[side]);
      if (name !== "") { d.text(name, cx[side], -ry - 14); }
    });
    if (figure.arrows !== false) {
      found.arrows.forEach(function (arrow) {
        arrowTo(d, "road", [cx[0] + wides[0][arrow[0]] / 2 + 8, y(arrow[0], 0)], [cx[1] - wides[1][arrow[1]] / 2 - 8, y(arrow[1], 1)]);
      });
    }
    return d.done("mapping", found.arrows.map(function (arrow) { return sides[0][arrow[0]] + " → " + sides[1][arrow[1]]; }).join(", "));
  }

  // A function machine: {machine: ["× 3", "+ 2"], in: 4, out: "?", names}. What goes in on the left, a box for each
  // rule in turn, and what comes out on the right. "?" is an empty box to write in. in and out can each be a list,
  // one number under another.
  function machine(figure, rich, say) {
    var d = new Drawing(say.marked), rules = figure.machine.map(function (rule) { return say(rule); }), names = figure.names || [];
    var sides = [figure.in, figure.out].map(function (side) { return side === undefined ? [] : [].concat(side).map(function (one) { return say(one); }); });
    var rows = Math.max(sides[0].length, sides[1].length, 1), stacked = sides[0].concat(sides[1]).some(function (label) { return FRACTION.test(drawn(label)); });
    var pitch = stacked ? 46 : 40, tall = 50, x = 0;
    function y(n) { return (n - (rows - 1) / 2) * pitch; }
    function column(labels, left, name) {
      var wide = Math.max.apply(null, [22].concat(labels.map(function (label) { return label === "?" ? 46 : wideOf(drawn(label)); }))), middle = left + wide / 2;
      labels.forEach(function (label, n) {
        if (label === "?") { d.rect("blank", middle - 23, y(n) - 15, 46, 30, 6); } else if (label !== "") { d.text(label, middle, y(n)); }
      });
      if (name !== "") { d.text(name, middle, y(0) - (stacked ? 34 : 28)); }
      return wide;
    }
    x += column(sides[0], 0, say(names[0])) + 8;
    rules.forEach(function (rule) {
      var wide = Math.max(64, wideOf(drawn(rule)) + 28);
      arrowTo(d, "road", [x, 0], [x + 36, 0]);
      d.rect("bond", x + 36, -tall / 2, wide, tall, 8);
      d.text(rule, x + 36 + wide / 2, 0);
      x += 36 + wide;
    });
    arrowTo(d, "road", [x, 0], [x + 36, 0]);
    column(sides[1], x + 44, say(names[1]));
    return d.done("machine", rules.join(", "));
  }

  // One gate of a circuit with its middle on (x, y), in the shape that names it. Returns where its wire leaves.
  function gate(d, kind, x, y, named) {
    var base = kind === "nand" ? "and" : kind === "nor" ? "or" : kind === "xnor" ? "xor" : kind, round = kind !== base || kind === "not";
    function at(dx, dy) { return r(x + dx) + " " + r(y + dy); }
    d.room(x - 30, y - 20).room(x + 28, y + 20);
    if (base === "and") { d.parts.push('<path class="gate" d="M ' + at(-24, -20) + " H " + r(x) + " A 20 20 0 0 1 " + at(0, 20) + " H " + r(x - 24) + ' Z"/>'); }
    else if (base === "not") { d.parts.push('<path class="gate" d="M ' + at(-20, -16) + " L " + at(12, 0) + " L " + at(-20, 16) + ' Z"/>'); }
    else {
      d.parts.push('<path class="gate" d="M ' + at(-24, -20) + " Q " + at(0, -20) + " " + at(20, 0) + " Q " + at(0, 20) + " " + at(-24, 20) + " Q " + at(-14, 0) + " " + at(-24, -20) + ' Z"/>');
      if (base === "xor") { d.parts.push('<path class="wire" d="M ' + at(-30, -20) + " Q " + at(-20, 0) + " " + at(-30, 20) + '"/>'); }
    }
    if (round) { d.circle("gate", base === "not" ? x + 16 : x + 24, y, 4); }
    // The name of a gate is written in it, and over the small triangle of a NOT.
    if (named) { d.parts.push('<text class="gate-name" x="' + r(x - (base === "and" ? 3 : 1)) + '" y="' + r((base === "not" ? y - 25 : y) + 3.6) + '">' + kind.toUpperCase() + "</text>"); }
    return base === "not" ? x + 20 : round ? x + 28 : x + 20;
  }
  // A logic circuit: {circuit: "(p and q) or not r", inputs: {p: 1, q: 0}, out, names}. An input for each letter
  // on the left, a gate for each sign of the statement, and wires from each part to the gate that takes it.
  function circuit(figure, rich, say) {
    var d = new Drawing(say.marked), found = Diagram.circuit(figure), row = 50, col = 104;
    if (!found.gates.length || found.notes.length) { return nothing("circuit"); }
    function gateAt(one) { return [one.column * col, one.y * row]; }
    var leaves = [];
    found.inputs.forEach(function (input) {
      var label = input.name + (input.value === null ? "" : " = " + input.value), wide = plainWide(drawn(label));
      d.text(label, -10 - wide / 2, input.y * row);
      d.circle("dot", 0, input.y * row, 2.6);
    });
    // The gates are drawn first, so that each says where its wire leaves, and the wires are put under them.
    var parts = d.parts;
    d.parts = [];
    var outs = found.gates.map(function (one) { var p = gateAt(one); return [gate(d, one.kind, p[0], p[1], figure.names === true), p[1]]; });
    var gates = d.parts;
    d.parts = parts;
    found.gates.forEach(function (one) {
      var p = gateAt(one), curved = ["or", "nor"].indexOf(one.kind) >= 0, double = ["xor", "xnor"].indexOf(one.kind) >= 0;
      one.wires.forEach(function (wire, n) {
        var from = wire.from === "input" ? [0, found.inputs[wire.at].y * row] : outs[wire.at];
        var py = p[1] + (one.wires.length === 1 ? 0 : n === 0 ? -10 : 10), px = p[0] - (one.kind === "not" ? 20 : curved ? 20 : double ? 26 : 24), mid = p[0] - 42;
        d.room(from[0], from[1]);
        d.parts.push('<path class="wire" d="M ' + r(from[0]) + " " + r(from[1]) + " H " + r(mid) + " V " + r(py) + " H " + r(px) + '"/>');
      });
    });
    var last = outs[outs.length - 1], out = say(figure.out);
    d.line("wire", last[0], last[1], last[0] + 28, last[1]);
    d.parts = d.parts.concat(gates);
    if (out === "?") { d.rect("blank", last[0] + 34, last[1] - 15, 40, 30, 6); }
    else if (out !== "") { d.text(out, last[0] + 36 + wideOf(drawn(out)) / 2, last[1]); }
    return d.done("circuit", String(figure.circuit));
  }

  // A number pyramid: {number_pyramid: [[""], [8, ""], [3, 5, 4]], solved}. Rows of bricks from the top down, each
  // brick over the two whose sum it is. "" is an empty brick. solved writes in every empty brick, worked out by
  // the page, and tints it.
  function numberPyramid(figure, rich, say) {
    var d = new Drawing(say.marked), rows = figure.number_pyramid, solved = null, high = 34;
    // A brick that holds the answer is one of the bricks the others are worked out from.
    var read = rows.map(function (row) {
      return row.map(function (brick) { return typeof brick === "string" && brick.indexOf("{}") >= 0 && typeof say.answer === "string" ? brick.split("{}").join(say.answer) : brick; });
    });
    if (figure.solved === true) { try { solved = Diagram.bricks(read); } catch (error) { solved = null; } }
    var bricks = rows.map(function (row, at) {
      return row.map(function (brick, n) {
        var open = brick === "" || brick === "?";
        if (!open || !solved) { return { label: say(brick), found: false }; }
        return { label: Core.show(typeof solved[at][n] === "number" ? exact(String(solved[at][n])) : solved[at][n]), found: true };
      });
    });
    var wide = Math.max.apply(null, [52].concat([].concat.apply([], bricks).map(function (brick) { return wideOf(drawn(brick.label)) + 18; })));
    if ([].concat.apply([], bricks).some(function (brick) { return FRACTION.test(drawn(brick.label)); })) { high = 44; }
    bricks.forEach(function (row, at) {
      row.forEach(function (brick, n) {
        var x = (n - at / 2) * wide, y = at * high;
        d.rect("brick" + (brick.found ? " on" : ""), x - wide / 2, y, wide, high);
        if (brick.label !== "") { d.text(brick.label, x, y + high / 2); }
      });
    });
    return d.done("number_pyramid", bricks.map(function (row) { return row.map(function (brick) { return brick.label || "_"; }).join(" "); }).join(" / "));
  }

  // Pascal's triangle: {pascal: 6, blank: [[4, 2]], highlight: [[5, 2]]}. So many rows from the 1 at the top,
  // which is row 0. blank leaves a number out, by its row and its place in the row, both counted from 0, with a
  // box to write it in. highlight tints one.
  function pascal(figure, rich, say) {
    var d = new Drawing(say.marked), count = Number(figure.pascal), hidden = {}, tinted = {}, rows = [[1]], n, k;
    (figure.blank || []).forEach(function (at) { hidden[at[0] + "," + at[1]] = true; });
    (figure.highlight || []).forEach(function (at) { tinted[at[0] + "," + at[1]] = true; });
    for (n = 1; n < count; n++) { rows.push(rows[n - 1].concat(1).map(function (value, at) { return at === 0 || at === n ? 1 : rows[n - 1][at - 1] + rows[n - 1][at]; })); }
    var wide = Math.max(38, plainWide(String(Math.max.apply(null, rows[rows.length - 1]))) + 14), high = 32;
    rows.forEach(function (row, at) {
      row.forEach(function (value, place) {
        var x = (place - at / 2) * wide, y = at * high, key = at + "," + place;
        if (hidden[key]) { d.rect("blank", x - Math.min(wide, 40) / 2 + 2, y - 13, Math.min(wide, 40) - 4, 26, 6); return; }
        if (tinted[key]) { d.rect("brick on", x - wide / 2 + 2, y - 13, wide - 4, 26, 6); }
        d.text(String(value), x, y);
      });
    });
    return d.done("pascal", String(count));
  }

  var DRAW = { shape: shape, line: numberLine, strip: strip, shaded: shaded, table: table,
    objects: objects, ten_frame: tenFrame, blocks: blocks, bond: bond, tally: tally, pictograph: pictograph,
    clock: clock, money: money, ruler: ruler, five_frame: fiveFrame, card: card, path: path, pick: pick, match: match, pattern: pattern, scene: scene, spinner: spinner,
    bar_graph: barGraph, line_plot: linePlot, plane: plane, number_chart: numberChart, circle_graph: circleGraph, box_plot: boxPlot,
    protractor: protractor, solid: solid,
    line_graph: lineGraph, polar: polar, unit_circle: unitCircle, normal_curve: normalCurve, sign_chart: signChart, space: space,
    geometry: geometry, cubes: cubeSolid, net: net, tiles: tiles, histogram: histogram, stem_leaf: stemLeaf, gantt: gantt,
    network: network, venn: venn, chips: chips, algebra_tiles: algebraTiles, tree: tree, factor_tree: factorTree, mapping: mapping,
    machine: machine, circuit: circuit, number_pyramid: numberPyramid, pascal: pascal, span: span, fraction_wall: fractionWall, area_model: areaModel,
    thermometer: thermometer, beaker: beaker, dial: dial, balance: balance, calendar: calendar,
    dice: dice, domino: domino, fingers: fingers, beads: beads, cube_train: cubeTrain, trace: trace, growing: growing };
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
  // asked: on a worksheet, the answers the problem states. A label that would say one says "?" in its place.
  function draw(figure, rich, languages, answer, asked) {
    var say = sayIn(languages, answer, asked);
    // A box is the sheet's own picture where it is whole unit cubes. Any other box is drawn here.
    if (figure && Array.isArray(figure.box)) { return labelKeptBack(cuboid(figure, rich || esc, say), say); }
    var kind = kindOf(figure);
    return kind ? labelKeptBack(withTextures(DRAW[kind](figure, rich || esc, say)), say) : null;
  }
  // A label written one way, to tell whether it says one of a problem's answers: "3:30 p.m." and "3:30p.m." are one.
  function sameLabel(text) { return drawn(text).replace(/\s+/g, "").toLowerCase(); }
  // What a picture's label says for a value on a worksheet: "?" where the value is the problem's own answer, so a
  // student who hears the sheet read aloud is not told what the picture is there to find. A clock's time, a shaded
  // fraction, a thermometer's reading and the place of a point are each what a question may ask.
  function keptBack(say, value) { return say && say.asked && say.asked.indexOf(sameLabel(value)) >= 0 ? "?" : value; }
  // A picture whose whole label is the answer says "?".
  function labelKeptBack(made, say) {
    if (!made || !say.asked) { return made; }
    made.html = made.html.replace(/^(<svg[^>]*? aria-label=")([^"]*)"/, function (all, head, label) {
      var plain = label.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
      return head + esc(keptBack(say, plain)) + '"';
    });
    return made;
  }
  // Where colours tell things apart, each colour has its texture too, so a copy in black and white keeps them
  // apart. A picture of one colour, or a sheet copied in colour (in_colour = true), has none. Each picture has its
  // own textures, so a picture on a tab that is hidden takes nothing from another.
  var TEXTURED = 0, TEXTURE_SHAPE = /<\w+ class="weave"[^>]*\/>/g;
  function withTextures(drawn) {
    if (!drawn || drawn.html.indexOf('class="weave"') < 0) { return drawn; }
    // A table of pictures is not one drawing: its colours are not known, and it keeps its plain colours.
    if (IN_COLOUR || !drawn.colours || drawn.colours.length < 2) { drawn.html = drawn.html.replace(TEXTURE_SHAPE, ""); return drawn; }
    var n = ++TEXTURED, own = function (text) { return text.replace(/kit-texture-([a-z]+)-N/g, "kit-texture-$1-" + n); };
    drawn.html = own(drawn.html.replace(/^<svg class="figure ([^"]*)"([^>]*)>/, '<svg class="figure $1 textured"$2>' + textures(drawn.colours)));
    return drawn;
  }
  // How a label is said on a sheet in these languages, with the checked answer wherever a key's label has {}.
  // answer: the checked answer as text, or { whole, places }: places holds what goes at {answer.1}, the first thing
  // a list answer states, and at {answer.a}, the answer of part (a) of a problem with parts.
  function sayIn(languages, answer, asked) {
    var whole = answer && typeof answer === "object" ? answer.whole : answer;
    var places = (answer && typeof answer === "object" && answer.places) || {};
    function say(label) {
      if (label === undefined || label === null) { return ""; }
      var words = typeof label !== "object" ? String(label) :
        (languages || Object.keys(label)).map(function (l) { return label[l]; }).filter(Boolean).join(" / ");
      if (answer === undefined || words.indexOf("{") < 0) { return words; }
      // The answer is handed over the kit's way, and is written here the way the sheet writes numbers.
      var filled = words.replace(/\{(?:answer\.([a-h1-9]))?\}/g, function (all, key) {
        var value = key ? places[key] : whole;
        return value === undefined || value === null ? all : (MARKS ? Core.localMarks(String(value), MARKS) : String(value));
      });
      if (filled !== words) { say.marked[filled] = true; }
      return filled;
    }
    say.marked = {};
    // The checked answer itself, for a picture the child answers on: the key marks it on the picture.
    say.answer = whole;
    say.languages = languages;
    say.asked = asked && asked.length ? asked.map(sameLabel) : null;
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
    ".figure-strip .part.bare { fill: #FFFFFF; }",
    ".figure .portion-ghost { opacity: .28; }",
    ".figure .portion-ghost path, .figure .portion-ghost circle, .figure .portion-ghost ellipse { stroke-dasharray: 2 2; }",
    ".figure .part.on { fill: color-mix(in srgb, var(--accent) 38%, #FFFFFF); }",
    ".figure .am-cut, .figure .hatch { stroke-width: 1; }",
    ".figure .plate { fill: #F6F7F8; stroke-width: 1.4; }",
    ".figure .die, .figure .tile { fill: #FFFFFF; }",
    ".figure .tile { fill: color-mix(in srgb, var(--accent) 22%, #FFFFFF); }",
    ".figure .pip { fill: var(--ink); stroke: none; }",
    ".figure .hand-skin { fill: #F6D3B8; }",
    ".figure .thumb-edge { stroke-width: 11.6; }",
    ".figure .thumb { stroke: #F6D3B8; stroke-width: 8.6; }",
    ".figure .bead { fill: #D64545; }",
    ".figure .bead.other { fill: #FFFFFF; }",
    ".figure .link { fill: color-mix(in srgb, var(--accent) 45%, #FFFFFF); }",
    ".figure .link.c1 { fill: #F2C14E; }",
    ".figure .link.c2 { fill: #7BC47F; }",
    ".figure .link.c3 { fill: #E8837E; }",
    ".figure .trace { stroke-width: 1.5; stroke-dasharray: .4 2.6; stroke-linecap: round; stroke-linejoin: round; stroke: var(--muted, #6B7280); }",
    ".figure text.trace-text { font-size: 62px; fill: transparent; stroke: var(--muted, #6B7280); stroke-width: 1.2; stroke-dasharray: 1 3; stroke-linecap: round; }",
    ".figure .open-line { stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; }",
    ".figure .tube, .figure .head, .figure .weight { fill: #FFFFFF; }",
    ".figure .head { fill: color-mix(in srgb, var(--accent) 14%, #FFFFFF); }",
    ".figure .mercury { fill: #D64545; stroke: none; }",
    ".figure .liquid { fill: color-mix(in srgb, var(--accent) 30%, #FFFFFF); stroke: none; }",
    ".figure .glass { stroke-width: 2.2; stroke-linejoin: round; }",
    ".figure .pan { fill: #E6E8EB; }",
    ".figure .beam { stroke-width: 4; stroke-linecap: round; }",
    ".figure .cord { stroke-width: 1.1; }",
    ".figure .day-ring { stroke: var(--accent); stroke-width: 2.6; }",
    ".figure .am-frame { stroke-width: 1.6; }",
    ".figure .am-ring { stroke: var(--accent); stroke-width: 3.2; }",
    ".figure line.checked { stroke: var(--accent); }",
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
    ".figure .mirror { stroke: var(--accent, #2C64A8); stroke-width: 1.6; stroke-dasharray: 7 4; }",
    // A texture shows only on a picture whose colours tell things apart. It is drawn in ink, thin, over the colour.
    ".figure .weave { display: none; stroke: none; pointer-events: none; }",
    ".figure.textured .weave { display: inline; }",
    ".figure .texture path, .figure .texture circle { stroke: var(--ink); stroke-width: .7; fill: transparent; }",
    ".figure .texture circle:not(.ring-dot) { fill: var(--ink); stroke: none; }",
    ".figure .coin.gold { fill: #F2DC8D; }",
    ".figure .reeded { stroke-width: 1.8; stroke-dasharray: 1 1.6; }",
    ".figure .lcd { fill: #F3F6F1; stroke-width: 2.4; }",
    ".figure .tick.fine { stroke-width: .7; }",
    ".figure.life { max-width: none !important; flex: none; }",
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
    ".figure-spinner text.small { paint-order: stroke; stroke: #FFFFFF; stroke-width: 3.5px; stroke-linejoin: round; }",
    ".figure .column { fill: color-mix(in srgb, var(--accent) 38%, #FFFFFF); stroke-width: 1.4; }",
    ".figure .column.second { fill: color-mix(in srgb, var(--accent) 78%, #FFFFFF); }",
    ".figure .column.third { fill: #FFFFFF; }",
    ".figure .column.fourth { fill: color-mix(in srgb, var(--ink) 55%, #FFFFFF); }",
    ".figure .lead { stroke-width: 1; stroke: var(--muted, #6B7280); }",
    ".figure .outlier { fill: var(--ink); }",
    ".figure .patch { fill: #FFFFFF; stroke: none; }",
    ".figure .critical { stroke: var(--accent); stroke-width: 3.2; }",
    ".figure .venn-on { fill: color-mix(in srgb, var(--accent) 30%, #FFFFFF); stroke: none; }",
    ".figure .frame-box { stroke-width: 1.3; }",
    ".figure .chip, .figure .atile.t-one { fill: #FCE9A6; }",
    ".figure .chip.minus, .figure .atile.t-minus { fill: #F6B9B0; }",
    ".figure .atile { stroke-width: 1.2; }",
    ".figure .atile.t-square { fill: #BBD7F2; }",
    ".figure .atile.t-strip { fill: #C6E6C0; }",
    ".figure .gate { fill: #FFFFFF; stroke-width: 1.8; }",
    ".figure text.gate-name { font-size: 9.5px; }",
    ".figure .wire { stroke-width: 1.4; }",
    ".figure .brick { fill: #FFFFFF; }",
    ".figure .brick.on { fill: color-mix(in srgb, var(--accent) 22%, #FFFFFF); }",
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
    ".figure .graph.dashed { stroke-width: 2; stroke-dasharray: 7 5; }",
    ".figure .point.open { fill: #FFFFFF; stroke-width: 2; }",
    ".figure .grid.fine { stroke-width: .5; }",
    ".figure .region { fill: var(--accent); fill-opacity: .16; stroke: none; }",
    ".figure .slab { fill: var(--accent); fill-opacity: .16; stroke-width: 1.2; }",
    ".figure .slope { stroke-width: 1.4; }",
    ".figure .graph.dotted { stroke-dasharray: 1.5 5; }",
    ".figure text.sign { font-size: 21px; }",
    ".figure .gap { stroke-width: 1.4; }",
    ".figure .cell.on { fill: color-mix(in srgb, var(--accent) 30%, #FFFFFF); }",
    ".figure .filled { fill: color-mix(in srgb, var(--paint) 55%, #FFFFFF); }",
    ".figure .shade { stroke: none; }",
    ".figure .plane { fill: color-mix(in srgb, var(--muted, #8A94A0) 12%, #FFFFFF); stroke-width: 1; }",
    ".figure .cut { fill: var(--accent); fill-opacity: .4; stroke-width: 1.3; }",
    ".figure .water { fill: #4F9BE0; fill-opacity: .34; stroke: none; }",
    ".figure .level { stroke: var(--ink); stroke-width: 1; }",
    ".figure .unit { stroke-width: .9; }",
    ".figure .iso-top { fill: color-mix(in srgb, var(--accent) 9%, #FFFFFF); }",
    ".figure .iso-front { fill: color-mix(in srgb, var(--accent) 24%, #FFFFFF); }",
    ".figure .iso-side { fill: color-mix(in srgb, var(--accent) 42%, #FFFFFF); }",
    ".figure .net-face { fill: color-mix(in srgb, var(--accent) 8%, #FFFFFF); }",
    ".figure .fold-under { stroke: color-mix(in srgb, var(--accent) 8%, #FFFFFF); stroke-width: 3; }",
    ".figure .fold { stroke-width: 1.2; stroke-dasharray: 5 4; }",
    ".figure .tile { fill: color-mix(in srgb, var(--paint, var(--accent)) 62%, #FFFFFF); stroke-width: 1.5; }",
    ".figure .tile.bare { fill: #FFFFFF; }",
    ".figure .cell { stroke: var(--accent); stroke-width: 1.6; }",
    ".figure .turned { fill-opacity: .08; }",
    ".figure .rim { stroke-width: 1; }",
    ".figure .slab { fill: var(--accent); fill-opacity: .5; stroke-width: 1; }",
    ".figure .turn-axis { stroke: var(--accent); stroke-width: 1.8; stroke-dasharray: 10 4 2 4; }",
    ".figure .over text { paint-order: stroke; stroke: color-mix(in srgb, var(--accent) 8%, #FFFFFF); stroke-width: 4px; stroke-linejoin: round; }",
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
    "table.figure.dense th, table.figure.dense td { padding: .02in .05in; min-width: .36in; height: .27in; font-size: .88em; }",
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
  // Whether the child writes the answer in the picture itself, where it leaves room: the numbers left out of a
  // path, the boxes on a number line, a numeral to go over. Such a problem needs no other place to write.
  function writtenOn(figure) {
    var kind = kindOf(figure);
    return (kind === "path" && Array.isArray(figure.missing) && figure.missing.length > 0) || kind === "trace" ||
      (kind === "line" && ((figure.blank || []).length > 0 || (figure.double_blank || []).length > 0));
  }
  function placed(figure) { return answeredOn(figure) && kindOf(figure) !== "pattern" && !figure.any; }
  return { draw: draw, piece: piece, own: own, plainBox: plainBox, KINDS: KINDS, answeredOn: answeredOn, writtenOn: writtenOn, placed: placed, WAYS: WAYS, PAINTS: Object.keys(PAINT), THINGS: THINGS, COLOURS: Object.keys(COLOURS), SIZES: Object.keys(SIZES), COINS: Object.keys(COINS.dollar),
    MONEY: Object.keys(COINS).reduce(function (all, name) { all[name] = Object.keys(COINS[name]); return all; }, {}), CSS: CSS };
});

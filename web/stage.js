// The story stage: plays a story lesson drawn on a canvas, with a living world, a camera and checked math.
//
// A story is one function:  export default function story(S) { return { beats, camera, math, draw } }
//   beats   [{ dur, en: "...", ... }]    the steps; each lasts `dur` seconds and has a caption in each pack language,
//                                        keyed by its code (en, es, ht, ...)
//   camera  [[t, x, y, zoom, "ease"]]    where the camera looks at story time t (world is 1280 x 720 at zoom 1)
//   math    { key: [latex, colour, o] }  every piece of math the story draws, typeset once by MathJax; o is optional:
//                                        { strut: false } to set it tight, { mistake: true } for a mistake the story
//                                        shows on purpose, whose equation is then not held to being true
//   images  { key: "assets/..." }        optional local PNG/JPEG/WebP artwork inlined by build_page.py and preloaded
//                                        before the first frame, drawn with S.image(g, key, x, y, w, h, opts)
//   draw(g, t, a, lang, cam)             draws one frame: lang is the language words in the picture are in (the
//                                        first of the two when both are shown); t is story time, a is ambient time (it keeps going when
//                                        paused, so the world stays alive), cam is the camera at t
//   S is the kit: S.values, what the build worked out (below), each with .text, written in its form, .latex, and
//   .number to draw with; S.lang (the language words in the picture are in, as in draw); S.ease, S.span, S.clamp,
//   S.lerp, S.rng; S.layer for parallax; S.poly, S.rrect, S.circle; S.words and S.math (both measured by the layout
//   check); S.mathWidth.
//
// The math is worked out when the page is built, never as it plays. Beside its function, a story declares it as data:
//   export const checked = {
//     values: { half: "3/6", total: "4 * 6" },                 // an expression in the math engine's language (reference/math-engine.md),
//                                                              // or [expression, form], as ["7/5", "mixed"]
//     facts: [["3/6 == 1/2", "3 of 6 bones is 1/2"]],          // each must be true, with the words that say it
//   };
// The Rust engine works out each value and each fact as the page is built, and a fact that is not true stops the build.
// The build then runs the story and reads every piece of its math and every caption: an equation of numbers that does
// not hold, or LaTeX that will not typeset, stops it too. As it plays, the story shows only the math and the captions
// the build read. A number drawn in words (S.words) is one written in the story or one of S.values. Arithmetic in
// pixels, time, easing and the camera is drawing, and stays in the story's code.
//
// Same interface as the manim-web lesson player (window.KitLesson), so the page treats both alike.
// Ideas from huashu-art-motion (MIT, github.com/alchaincyf/huashu-art-motion): time decides every frame, zoom is
// interpolated evenly, ambient motion never stops, and a step that stands still is a problem.
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) { module.exports = api; } else { root.KitStage = api; }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var W = 1280, H = 720;
  var STILL = 0.3;            // percent of the picture that must change in half a second, in every step

  /* ---------- motion ---------- */
  function clamp(x, a, b) { a = a === undefined ? 0 : a; b = b === undefined ? 1 : b; return Math.max(a, Math.min(b, x)); }
  function lerp(a, b, p) { return a + (b - a) * p; }
  var ease = {
    linear: function (p) { return clamp(p); },
    smooth: function (p) { p = clamp(p); return p * p * p * (p * (6 * p - 15) + 10); },
    sineInOut: function (p) { return 0.5 - 0.5 * Math.cos(Math.PI * clamp(p)); },
    expoOut: function (p) { p = clamp(p); return p >= 1 ? 1 : 1 - Math.pow(2, -10 * p); },
    backOut: function (p) { p = clamp(p); var s = 1.7; return 1 + (s + 1) * Math.pow(p - 1, 3) + s * Math.pow(p - 1, 2); },
    longTail: function (p) { return 1 - Math.pow(1 - clamp(p), 3.2); }
  };
  function span(t, t0, dur) { return clamp((t - t0) / dur); }
  function rng(seed) { seed = seed % 2147483647 || 1; return function () { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }

  // The camera at time t. Keys: [t, x, y, zoom, ease name]; the ease shapes the move into that key.
  // Zoom is interpolated on a log scale, so each frame enlarges by the same factor.
  function cameraAt(keys, t) {
    if (!keys || !keys.length) { return { x: W / 2, y: H / 2, z: 1 }; }
    if (t <= keys[0][0]) { return { x: keys[0][1], y: keys[0][2], z: keys[0][3] }; }
    var i = 0;
    while (i + 1 < keys.length && keys[i + 1][0] <= t) { i++; }
    if (i + 1 >= keys.length) { var k = keys[keys.length - 1]; return { x: k[1], y: k[2], z: k[3] }; }
    var a = keys[i], b = keys[i + 1], shape = ease[b[4] || "sineInOut"] || ease.sineInOut;
    var p = shape((t - a[0]) / (b[0] - a[0]));
    return { x: lerp(a[1], b[1], p), y: lerp(a[2], b[2], p), z: Math.exp(lerp(Math.log(a[3]), Math.log(b[3]), p)) };
  }
  function starts(beats) { var s = 0; return beats.map(function (b) { var at = s; s += b.dur; return at; }); }
  function beatAt(list, t) { var i = 0; while (i + 1 < list.length && t >= list[i + 1] - 1e-6) { i++; } return i; }

  // Words and math on screen: any two on top of each other, any cut by the edge of the stage, and any too small to
  // read where it lands. Sizes are on the 1280 x 720 stage. Math normally shares a fraction-height strut, so its digits
  // fill only about half its box; math typeset without the strut ("math-tight") fills its box.
  var SMALLEST = { words: 22, math: 44, "math-tight": 28 };
  function layoutProblems(boxes, stage) {
    var found = [], TOUCH = 4;
    boxes.forEach(function (b, i) {
      var least = SMALLEST[b.kind];
      var visible = b.x1 > 0 && b.y1 > 0 && b.x0 < stage.w && b.y0 < stage.h;
      if (least && visible && b.y1 - b.y0 < least) { found.push({ kind: "too small", what: [b.what] }); }
      var inside = b.x0 >= 0 && b.y0 >= 0 && b.x1 <= stage.w && b.y1 <= stage.h;
      var away = b.x1 <= 0 || b.y1 <= 0 || b.x0 >= stage.w || b.y0 >= stage.h;
      if (!inside && !away) { found.push({ kind: "cut by the edge", what: [b.what] }); }
      boxes.slice(i + 1).forEach(function (c) {
        var dx = Math.min(b.x1, c.x1) - Math.max(b.x0, c.x0), dy = Math.min(b.y1, c.y1) - Math.max(b.y0, c.y0);
        if (dx > TOUCH && dy > TOUCH) { found.push({ kind: "overlap", what: [b.what, c.what] }); }
      });
    });
    return found;
  }

  // The words and math that are at rest: in the same place a moment later. Words passing through (a camera move,
  // a flag dropping in, a number travelling to its new line) are not judged; nobody reads them mid-move.
  function resting(now, later) {
    return now.filter(function (b) {
      return later.some(function (c) { return c.what === b.what && Math.abs(c.x0 - b.x0) < 1 && Math.abs(c.y0 - b.y0) < 1 && Math.abs(c.x1 - b.x1) < 1; });
    });
  }

  /* ---------- looks: the same story, drawn in different hands ---------- */
  // A story draws its shapes with S.poly, S.rrect and S.circle. The look decides how each filled shape is drawn:
  //   flat    plain fills, as drawn
  //   sketch  hand-drawn with Rough.js (MIT, roughjs.com): a wobbly line and a hachure or solid fill
  //   paper   cut paper: a slightly torn edge, a soft shadow and paper grain, after papercraft (MIT,
  //           github.com/xikhar/papercraft). Written for this kit; no code was copied.
  //   chalk   chalk on a slate: the side of the chalk dragged in runs across the shape (a scumble), an outline
  //           broken by the board's tooth with a haze of dust, after the chalkboard style of anidoodle (Apache 2.0,
  //           github.com/alexgreensh/anidoodle). Written for this kit; no code was copied.
  // Words and math are never restyled: they must stay easy to read.
  var LOOKS = ["flat", "sketch", "paper", "chalk"];
  var ROUGH = "https://cdn.jsdelivr.net/npm/roughjs@4.6.6/bundled/rough.esm.js";
  function lookOf(name) { return LOOKS.indexOf(name) >= 0 ? name : "flat"; }
  var outline = {
    rrect: function (x, y, w, h, r) {
      r = Math.max(0, Math.min(r || 0, w / 2, h / 2));
      var pts = [], corners = [[x + w - r, y + r, -Math.PI / 2], [x + w - r, y + h - r, 0], [x + r, y + h - r, Math.PI / 2], [x + r, y + r, Math.PI]];
      corners.forEach(function (c) { for (var k = 0; k <= 4; k++) { var a = c[2] + k * Math.PI / 8; pts.push([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]); } });
      return pts;
    },
    circle: function (x, y, r) {
      var n = Math.max(16, Math.min(48, Math.round(r))), pts = [];
      for (var k = 0; k < n; k++) { var a = k / n * Math.PI * 2; pts.push([x + r * Math.cos(a), y + r * Math.sin(a)]); }
      return pts;
    }
  };
  // A cut-paper edge: each side split into short runs that wobble a little. The wobble comes from the seed and the
  // point's place along the outline, so the same shape gets the same edge every frame and nothing flickers.
  function cutEdge(pts, seed) {
    var r = rng(seed * 7919 + pts.length), out = [];
    pts.forEach(function (p, i) {
      var q = pts[(i + 1) % pts.length], len = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.round(len / 14));
      var nx = len ? -(q[1] - p[1]) / len : 0, ny = len ? (q[0] - p[0]) / len : 0;
      for (var k = 0; k < n; k++) {
        var f = k / n, wob = k === 0 ? 0 : (r() - 0.5) * 2.4;
        out.push([p[0] + (q[0] - p[0]) * f + nx * wob, p[1] + (q[1] - p[1]) * f + ny * wob]);
      }
    });
    return out;
  }
  function shapeSeed(kind, size, fill) {             // the same for a shape wherever it moves, so a moving shape keeps its edge
    var s = kind + ":" + Math.round(size) + ":" + fill, h = 7;
    for (var i = 0; i < s.length; i++) { h = (h * 31 + s.charCodeAt(i)) % 2147483647; }
    return h || 1;
  }
  function darker(color) {
    var m = /^#([0-9a-f]{6})$/i.exec(color || "");
    if (!m) { return "rgba(40,30,20,0.85)"; }
    var n = parseInt(m[1], 16), c = [n >> 16, (n >> 8) & 255, n & 255].map(function (v) { return Math.round(v * 0.55); });
    return "rgb(" + c.join(",") + ")";
  }
  var GRAIN = null, GRAIN_FROM = 24;   // pieces smaller than this get no grain: on them it is a few specks no one sees
  function grain(g) {                                 // a small tile of paper fibre and mottle
    if (!GRAIN) {
      var c = document.createElement("canvas"); c.width = c.height = 96;
      var x = c.getContext("2d"), r = rng(17);
      for (var k = 0; k < 900; k++) { x.fillStyle = r() < 0.5 ? "rgba(255,255,255,0.5)" : "rgba(80,60,40,0.35)"; x.fillRect(r() * 96, r() * 96, 1 + r() * 2, 1); }
      GRAIN = c;
    }
    // One pattern per canvas: making a new one for every shape, every frame, was most of the paper look's cost.
    if (!g.__grain) { g.__grain = g.createPattern(GRAIN, "repeat"); }
    return g.__grain;
  }
  function trace(g, pts) { g.beginPath(); pts.forEach(function (p, i) { if (i) { g.lineTo(p[0], p[1]); } else { g.moveTo(p[0], p[1]); } }); g.closePath(); }

  /* ---------- chalk ---------- */
  function insidePoly(pts, x, y) {
    var c = false;
    for (var i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      var a = pts[i], b = pts[j];
      if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) { c = !c; }
    }
    return c;
  }
  // The side of the chalk dragged across a shape: parallel runs at `angle`, `gap` apart, each cut to the inside of
  // the shape. The runs wobble a little, from the seed, so the same shape always gets the same scumble.
  function scumbleRuns(pts, angle, gap, seed) {
    var r = rng(seed), xs = pts.map(function (p) { return p[0]; }), ys = pts.map(function (p) { return p[1]; });
    var cx = (Math.min.apply(null, xs) + Math.max.apply(null, xs)) / 2, cy = (Math.min.apply(null, ys) + Math.max.apply(null, ys)) / 2;
    var reach = Math.hypot(Math.max.apply(null, xs) - Math.min.apply(null, xs), Math.max.apply(null, ys) - Math.min.apply(null, ys)) / 2 + gap;
    var ux = Math.cos(angle), uy = Math.sin(angle), nx = -uy, ny = ux, runs = [], STEP = 4;
    for (var off = -reach; off <= reach; off += gap) {
      var o = off + (r() - 0.5) * gap * 0.3, run = [];
      for (var d = -reach; d <= reach; d += STEP) {
        var x = cx + nx * o + ux * d, y = cy + ny * o + uy * d;
        if (insidePoly(pts, x, y)) { run.push([x, y]); }
        else if (run.length) { if (run.length > 1) { runs.push(run); } run = []; }
      }
      if (run.length > 1) { runs.push(run); }
    }
    return runs;
  }
  function runsDrawn(count, progress) { return Math.floor(count * clamp(progress)); }
  function pastel(color, k) {
    var m = /^#([0-9a-f]{6})$/i.exec(color || "");
    if (!m) { return "rgba(244,240,230,0.9)"; }
    var n = parseInt(m[1], 16), c = [n >> 16, (n >> 8) & 255, n & 255].map(function (v) { return Math.round(v + (255 - v) * k); });
    return "rgb(" + c.join(",") + ")";
  }
  var SLATE = "#2E3B35", TOOTH = null;
  function tooth(g) {                                 // specks of bare board that break up chalk marks
    if (!TOOTH) {
      var c = document.createElement("canvas"); c.width = c.height = 64;
      var x = c.getContext("2d"), r = rng(29); x.fillStyle = SLATE;
      for (var k = 0; k < 260; k++) { x.globalAlpha = 0.35 + r() * 0.5; x.fillRect(r() * 64, r() * 64, 1 + r() * 1.6, 1 + r() * 1.2); }
      TOOTH = c;
    }
    return g.createPattern(TOOTH, "repeat");
  }
  function chalkStroke(g, pts, color, width, progress, seed, closed) {
    var path = closed ? pts.concat([pts[0]]) : pts, total = 0, k;
    for (k = 1; k < path.length; k++) { total += Math.hypot(path[k][0] - path[k - 1][0], path[k][1] - path[k - 1][1]); }
    var upto = total * clamp(progress === undefined ? 1 : progress);
    if (upto <= 0) { return; }
    var r = rng(seed || 1);
    function along(drawDust) {
      g.beginPath();
      var done = 0, pen = false;
      for (var i = 1; i < path.length && done < upto; i++) {
        var a = path[i - 1], b = path[i], len = Math.hypot(b[0] - a[0], b[1] - a[1]), step = 5;
        for (var d = 0; d < len && done + d < upto; d += step) {
          var f = d / len, x = a[0] + (b[0] - a[0]) * f + (r() - 0.5) * 1.2, y = a[1] + (b[1] - a[1]) * f + (r() - 0.5) * 1.2;
          var skip = !drawDust && r() < 0.08;           // the board's tooth breaks the line now and then
          if (skip) { pen = false; continue; }
          if (pen) { g.lineTo(x, y); } else { g.moveTo(x, y); pen = true; }
        }
        done += len;
      }
      g.stroke();
    }
    g.save(); g.lineCap = "round"; g.lineJoin = "round"; g.strokeStyle = color;
    g.globalAlpha *= 0.13; g.lineWidth = width * 2.8; along(true); g.restore();
    g.save(); g.lineCap = "round"; g.lineJoin = "round"; g.strokeStyle = color; g.lineWidth = width; g.globalAlpha *= 0.9; along(false); g.restore();
  }
  function chalkFill(g, pts, color, progress, seed, gap) {
    var runs = scumbleRuns(pts, -0.5, gap || 6, seed), n = runsDrawn(runs.length, progress === undefined ? 1 : progress), r = rng(seed + 3);
    g.save(); g.lineCap = "round"; g.strokeStyle = color;
    g.globalAlpha *= 0.1; g.lineWidth = (gap || 6) * 2.2;
    for (var i = 0; i < n; i++) { trace0(g, runs[i]); g.stroke(); }
    g.restore();
    g.save(); g.lineCap = "round"; g.strokeStyle = color; g.lineWidth = (gap || 6) * 0.85;
    for (var j = 0; j < n; j++) { g.globalAlpha = 0.55 + r() * 0.2; trace0(g, runs[j].map(function (p) { return [p[0] + (r() - 0.5) * 1.4, p[1] + (r() - 0.5) * 1.4]; })); g.stroke(); }
    g.restore();
  }
  function trace0(g, pts) { g.beginPath(); pts.forEach(function (p, i) { if (i) { g.lineTo(p[0], p[1]); } else { g.moveTo(p[0], p[1]); } }); }

  /* ---------- figures in ink ---------- */
  // The gait solver below (GAITS, gait, kneeAt, minJerk, smoothStep) is ported from line-art-animation, lib/gait.ts
  // (github.com/JDhruv14/line-art-animation), under its MIT licence:
  // MIT License
  //
  // Copyright (c) 2026 JDhruv14
  //
  // Permission is hereby granted, free of charge, to any person obtaining a copy
  // of this software and associated documentation files (the "Software"), to deal
  // in the Software without restriction, including without limitation the rights
  // to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
  // copies of the Software, and to permit persons to whom the Software is
  // furnished to do so, subject to the following conditions:
  //
  // The above copyright notice and this permission notice shall be included in all
  // copies or substantial portions of the Software.
  //
  // THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
  // IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
  // FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
  // AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
  // LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
  // OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
  // SOFTWARE.
  //
  // The gait solver is ported from line-art-animation (MIT, github.com/JDhruv14/line-art-animation, lib/gait.ts).
  // Figure space: about 95 units tall, feet on y = 120, facing +x, hip above x = 40. A planted foot slides back at
  // exactly the walking speed, so it stays still on the ground; the swinging foot follows a minimum-jerk path; the
  // heel peels off before the swing; the hip rises over each step and dips when both feet are down.
  var GAITS = {
    walk: { period: 1.0, duty: 0.62, stride: 24, lift: 3.4, heelOff: 15, heelKick: 0, thigh: 23, shin: 23, ankleY: 118.4, ground: 120, toe: 4.2 },
    run: { period: 0.5, duty: 0.36, stride: 16, lift: 12, heelOff: 10, heelKick: 3.5, thigh: 13, shin: 13, ankleY: 118, ground: 120, toe: 3 }
  };
  function smoothStep(e0, e1, x) { var t = clamp((x - e0) / (e1 - e0)); return t * t * (3 - 2 * t); }
  function minJerk(t) { return t * t * t * (10 - 15 * t + 6 * t * t); }
  function kneeAt(hip, ankle, l1, l2) {
    var dx = ankle[0] - hip[0], dy = ankle[1] - hip[1], d = Math.min(Math.hypot(dx, dy), l1 + l2 - 0.01), th = Math.atan2(dy, dx);
    var al = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
    var c1 = [hip[0] + l1 * Math.cos(th - al), hip[1] + l1 * Math.sin(th - al)], c2 = [hip[0] + l1 * Math.cos(th + al), hip[1] + l1 * Math.sin(th + al)];
    return c1[0] > c2[0] ? c1 : c2;
  }
  function gait(kind) {
    var o = GAITS[kind] || GAITS.walk, S2 = o.stride, reach = (o.thigh + o.shin) * 0.983, restHip = o.ankleY - reach, speed = S2 / (o.duty * o.period);
    function foot(u) {
      u = ((u % 1) + 1) % 1;
      if (u < o.duty) {
        var x = 40 + S2 / 2 - (S2 * u) / o.duty, peel = smoothStep(o.duty - 0.14, o.duty, u), th = (o.heelOff * peel * Math.PI) / 180;
        var px = x + o.toe, py = o.ground, ox = -o.toe, oy = o.ankleY - o.ground;
        return { ankle: [px + ox * Math.cos(th) - oy * Math.sin(th), py + ox * Math.sin(th) + oy * Math.cos(th)], pitch: o.heelOff * peel, stance: true };
      }
      var s = (u - o.duty) / (1 - o.duty);
      return { ankle: [40 - S2 / 2 + S2 * minJerk(s) - o.heelKick * Math.sin(Math.PI * Math.min(1, s * 1.6)), o.ankleY - o.lift * Math.pow(Math.sin(Math.PI * Math.pow(s, o.heelKick ? 0.7 : 1)), 1.2)],
        pitch: o.heelOff * Math.pow(1 - smoothStep(0, 0.55, s), 1.4), stance: false };
    }
    return {
      speed: speed, period: o.period,
      pose: function (phase, go) {
        go = go === undefined ? 1 : go;
        var raw = [foot(phase), foot(phase + 0.5)];
        if (go < 1) { raw.forEach(function (f, i) { var rest = 40 + (i ? -2 : 2); f.ankle = [rest + (f.ankle[0] - rest) * go, o.ankleY + (f.ankle[1] - o.ankleY) * go]; f.pitch *= go; if (go <= 0) { f.stance = true; } }); }
        var hipY = restHip, half = ((phase % 0.5) + 0.5) % 0.5;
        if (o.heelKick && go >= 1) { hipY = half < o.duty ? restHip + 1.4 * Math.sin(Math.PI * half / o.duty) : restHip - 2.6 * Math.sin(Math.PI * (half - o.duty) / (0.5 - o.duty)); }
        else { raw.forEach(function (f) { if (f.stance) { var dx = f.ankle[0] - 40; hipY = Math.max(hipY, f.ankle[1] - Math.sqrt(Math.max(1, reach * reach - dx * dx))); } }); }
        var hip = [40, hipY];
        var feet = raw.map(function (f) { return { ankle: f.ankle, pitch: f.pitch, stance: f.stance, knee: kneeAt(hip, f.ankle, o.thigh, o.shin) }; });
        return { hip: hip, feet: feet, front: feet[0].ankle[0] >= feet[1].ankle[0] ? 0 : 1, bob: hipY - restHip };
      }
    };
  }
  // A limb in the line-art way: two open pen lines either side of a soft curve through the joints, paper (or cloth)
  // between them, the lines stopping a little short at the far end. Never a closed tube.
  function inkLimb(g, joints, width, fill, ink, pen) {
    var s0 = joints[0], e = joints[joints.length - 1], c = [(s0[0] + e[0]) / 2, (s0[1] + e[1]) / 2];
    if (joints.length === 3) { var m = joints[1]; c = [m[0] + 0.55 * (m[0] - c[0]), m[1] + 0.55 * (m[1] - c[1])]; }
    var P = [];
    for (var i = 0; i <= 16; i++) { var t = i / 16, u = 1 - t; P.push([u * u * s0[0] + 2 * u * t * c[0] + t * t * e[0], u * u * s0[1] + 2 * u * t * c[1] + t * t * e[1]]); }
    var half = (width - pen) / 2;
    function side(sgn) { return P.map(function (p, k) { var q = P[Math.min(P.length - 1, k + 1)], o = P[Math.max(0, k - 1)], dx = q[0] - o[0], dy = q[1] - o[1], l = Math.hypot(dx, dy) || 1; return [p[0] - dy / l * half * sgn, p[1] + dx / l * half * sgn]; }); }
    var L = side(1), R = side(-1);
    g.fillStyle = fill; trace(g, L.concat(R.slice().reverse())); g.fill();
    g.strokeStyle = ink; g.lineWidth = pen; g.lineCap = "round"; g.lineJoin = "round";
    trace0(g, L.slice(0, L.length - 1)); g.stroke(); trace0(g, R.slice(0, R.length - 2)); g.stroke();
  }
  function inkFigure(g, x, y, pose, o) {
    o = o || {};
    var s = (o.height || 150) / 95, dir = o.dir || 1, ink = o.ink || "#1c1c1c", paper = o.paper || "#fdfdfc", PEN = 1.35;
    var still = o.a === undefined ? 0 : (1 - (o.go === undefined ? 0 : o.go)), breathe = still * Math.sin(o.a * 2.1) * 0.6, sway = still * Math.sin(o.a * 0.7) * 1.2;
    var hip = [pose.hip[0], pose.hip[1]], lean = (o.lean || 1.5) + sway, neck = [40 + lean, hip[1] - 34 - breathe], shoulder = [neck[0], neck[1] + 4];
    var back = 1 - pose.front, frontLeg = pose.front;
    function arm(i) {
      var swing = o.point && i === pose.front ? -100 : -(pose.feet[i === 0 ? 1 : 0].ankle[0] - 40) * 1.1 + (o.carry && i === pose.front ? -20 : 0);
      // degrees from straight down, negative swings forward; an arm swings opposite its own leg
      var r1 = swing * Math.PI / 180, elbow = [shoulder[0] - 14 * Math.sin(r1), shoulder[1] + 14 * Math.cos(r1)];
      var r2 = (swing + (o.point && i === pose.front ? 10 : -18)) * Math.PI / 180, hand = [elbow[0] - 13 * Math.sin(r2), elbow[1] + 13 * Math.cos(r2)];
      inkLimb(g, [shoulder, elbow, hand], 6.8, o.shirt || paper, ink, PEN);
      g.fillStyle = o.skin || paper; g.beginPath(); g.arc(hand[0], hand[1], 2.4, 0, Math.PI * 2); g.fill(); g.strokeStyle = ink; g.lineWidth = PEN; g.stroke();
      return hand;
    }
    function leg(i) {
      var f = pose.feet[i];
      inkLimb(g, [hip, f.knee, f.ankle], 7.6, o.trousers || paper, ink, PEN);
      var r = f.pitch * Math.PI / 180, c = Math.cos(r), sn = Math.sin(r);
      function S2(px, py) { return [f.ankle[0] + px * c - py * sn, f.ankle[1] + px * sn + py * c]; }
      g.fillStyle = ink; trace(g, [S2(-1.6, -0.6), S2(4.6, -0.2), S2(6.4, 1.0), S2(5.6, 1.6), S2(-1.4, 1.5)]); g.fill();
    }
    g.save(); g.translate(x, y); g.scale(dir * s, s); g.translate(-40, -120);
    arm(back); leg(back);
    g.fillStyle = o.shirt || paper; g.strokeStyle = ink; g.lineWidth = PEN; g.lineJoin = "round";      // the body
    trace(g, [[shoulder[0] - 9.5, shoulder[1] + 1], [shoulder[0] - 4, shoulder[1] - 2], [shoulder[0] + 4, shoulder[1] - 2], [shoulder[0] + 9.5, shoulder[1] + 1],
      [hip[0] + 8.5, hip[1] + 3], [hip[0] - 8.5, hip[1] + 3]]); g.fill(); g.stroke();
    leg(frontLeg);
    var head = [neck[0] + 1, neck[1] - 10 + still * Math.max(0, Math.sin(o.a * 0.9)) * 0.8];
    g.fillStyle = o.skin || paper; g.beginPath(); g.arc(head[0], head[1], 8.5, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = o.hair || ink; g.beginPath(); g.arc(head[0] - 0.6, head[1] - 1.4, 8.6, Math.PI * 0.95, Math.PI * 2.05); g.closePath(); g.fill();
    g.fillStyle = ink; g.beginPath(); g.arc(head[0] + 5.2, head[1] + 0.6, 0.9, 0, Math.PI * 2); g.fill();
    var hand = arm(pose.front);
    g.restore();
    return [x + dir * s * (hand[0] - 40), y + s * (hand[1] - 120)];
  }

  /* ---------- the kit a story draws with ---------- */
  // values: what the build worked out from the story's checked values. A name the story did not declare stops it.
  function makeKit(values) {
    var known = Object.freeze(Object.assign({}, values || {}));
    var S = { ease: ease, clamp: clamp, lerp: lerp, span: span, rng: rng, W: W, H: H, boxes: null, maths: {},
      values: typeof Proxy !== "function" ? known : new Proxy(known, { get: function (all, name) {
        if (typeof name !== "string" || name in all || name === "then" || name === "toJSON") { return all[name]; }
        throw new Error("S.values has no " + name + ": declare it in checked.values, beside the story.");
      } }) };
    // A layer `depth` deep moves that fraction of the camera's move: 0 is the far sky, 1 is the ground the story is on.
    S.layer = function (g, cam, depth, fn) {
      g.save();
      var z = 1 + (cam.z - 1) * depth;
      g.translate(W / 2, H / 2); g.scale(z, z); g.translate(-(W / 2 + (cam.x - W / 2) * depth), -(H / 2 + (cam.y - H / 2) * depth));
      fn(); g.restore();
    };
    S.look = "flat"; S.rough = null; S.roughCanvases = typeof WeakMap === "function" ? new WeakMap() : null;
    S.images = {};
    // Draw a preloaded story image (backdrop or transparent sprite) by key from spec.images.
    // opts: { alpha, rotate, flipX, anchor: "tl" | "center", fit: "contain" | "cover" | "fill", radius }.
    S.image = function (g, key, x, y, w, h, o) {
      var entry = S.images[key];
      if (!entry || !entry.img) { return false; }
      o = o || {};
      var alpha = o.alpha === undefined ? 1 : clamp(o.alpha);
      if (alpha <= 0) { return true; }
      var iw = entry.w || entry.img.naturalWidth || w || 1, ih = entry.h || entry.img.naturalHeight || h || 1;
      var fit = o.fit || "contain", dx = 0, dy = 0, dw = w, dh = h, sx = 0, sy = 0, sw = iw, sh = ih;
      if (fit === "contain") {
        var scale = Math.min(w / iw, h / ih);
        dw = iw * scale; dh = ih * scale; dx = (w - dw) / 2; dy = (h - dh) / 2;
      } else if (fit === "cover") {
        var cov = Math.max(w / iw, h / ih);
        sw = w / cov; sh = h / cov; sx = (iw - sw) / 2; sy = (ih - sh) / 2;
      }
      var left = o.anchor === "center" ? x - w / 2 : x, top = o.anchor === "center" ? y - h / 2 : y;
      g.save();
      g.globalAlpha *= alpha;
      if (o.rotate || o.flipX) {
        g.translate(left + w / 2, top + h / 2);
        if (o.rotate) { g.rotate(o.rotate); }
        if (o.flipX) { g.scale(-1, 1); }
        g.translate(-(left + w / 2), -(top + h / 2));
      }
      if (o.radius > 0 && g.roundRect) {
        g.beginPath(); g.roundRect(left, top, w, h, o.radius); g.clip();
      }
      g.drawImage(entry.img, sx, sy, sw, sh, left + dx, top + dy, dw, dh);
      g.restore();
      return true;
    };
    // Fill one shape in the current look. `size` is about how big it is; small specks (dust, pebbles) stay flat.
    function paint(g, kind, size, flatFill, points) {
      var fill = g.fillStyle;
      if (S.look === "flat" || size < 7 || typeof fill !== "string") { flatFill(); return; }
      var pts = points(), seed = shapeSeed(kind, size, fill);
      if (S.look === "sketch" && S.rough) {
        var rc = S.roughCanvases.get(g.canvas);
        if (!rc) { rc = S.rough.canvas(g.canvas); S.roughCanvases.set(g.canvas, rc); }
        var big = size > 160;
        rc.polygon(pts, { fill: fill, fillStyle: big ? "solid" : "hachure", hachureGap: Math.max(4, size / 9), fillWeight: 1.6,
          stroke: darker(fill), strokeWidth: big ? 1.2 : 1.6, roughness: big ? 0.6 : 1.1, bowing: 0.8, seed: seed });
        return;
      }
      if (S.look === "chalk") {
        var soft = pastel(fill, 0.35);
        chalkFill(g, pts, soft, 1, seed, Math.max(4, Math.min(8, size / 10)));
        chalkStroke(g, pts, pastel(fill, 0.6), Math.max(1.6, Math.min(3, size / 40)), 1, seed, true);
        return;
      }
      if (S.look === "paper") {
        var edge = cutEdge(pts, seed);
        g.save();
        if (size > 12) { g.shadowColor = "rgba(60,40,20,0.28)"; g.shadowBlur = Math.min(14, size / 6); g.shadowOffsetY = Math.min(4, size / 20); }
        trace(g, edge); g.fill(); g.restore();
        // The path outlives restore(), so the grain and the edge reuse it. Filling the path again with the grain looks
        // the same as clipping to it and filling a box (checked pixel by pixel), and costs far less than a clip.
        if (size > GRAIN_FROM) { g.save(); g.globalAlpha *= 0.22; g.fillStyle = grain(g); g.fill(); g.restore(); }
        g.save(); g.strokeStyle = "rgba(255,255,255,0.35)"; g.lineWidth = 1; g.stroke(); g.restore();
        return;
      }
      flatFill();
    }
    function span2(pts) { var xs = pts.map(function (p) { return p[0]; }), ys = pts.map(function (p) { return p[1]; }); return Math.max(Math.max.apply(null, xs) - Math.min.apply(null, xs), Math.max.apply(null, ys) - Math.min.apply(null, ys)); }
    S.poly = function (g, pts) {
      paint(g, "poly" + pts.length, span2(pts), function () { trace(g, pts); g.fill(); }, function () { return pts; });
    };
    S.rrect = function (g, x, y, w, h, r) {
      paint(g, "rrect", Math.max(w, h), function () { g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); }, function () { return outline.rrect(x, y, w, h, r); });
    };
    S.circle = function (g, x, y, r) {
      paint(g, "circle", r * 2, function () { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); }, function () { return outline.circle(x, y, r); });
    };
    // Remember where a word or a piece of math lands on the stage, for the layout check.
    function note(g, what, x0, y0, x1, y1, alpha, kind) {
      if (!S.boxes || alpha < 0.5) { return; }
      var m = g.getTransform(), scale = g.canvas.width / W;
      var xs = [], ys = [];
      [[x0, y0], [x1, y0], [x0, y1], [x1, y1]].forEach(function (p) { xs.push((m.a * p[0] + m.c * p[1] + m.e) / scale); ys.push((m.b * p[0] + m.d * p[1] + m.f) / scale); });
      S.boxes.push({ what: what, kind: kind, x0: Math.min.apply(null, xs), y0: Math.min.apply(null, ys), x1: Math.max.apply(null, xs), y1: Math.max.apply(null, ys) });
    }
    S.words = function (g, text, x, y, size, color, align, weight) {
      align = align || "center";
      g.font = (weight || 600) + " " + size + 'px "Lexend"'; g.fillStyle = color; g.textAlign = align; g.textBaseline = "middle";
      g.fillText(text, x, y);
      var w = g.measureText(text).width, x0 = align === "left" ? x : align === "right" ? x - w : x - w / 2;
      note(g, text, x0, y - size * 0.55, x0 + w, y + size * 0.55, g.globalAlpha, "words");
      return w;
    };
    // Chalk, in any look: lines, fills and words that can be drawn part-way (progress 0 to 1), so a board writes itself.
    S.chalkLine = function (g, pts, color, width, progress, seed) { chalkStroke(g, pts, color, width || 2.4, progress, seed || 1, false); };
    S.chalkFill = function (g, pts, color, progress, seed) { chalkFill(g, pts, color, progress, seed || 1, 6); };
    S.chalkWords = function (g, text, x, y, size, color, align, progress) {
      if (progress !== undefined && progress <= 0) { return 0; }
      g.save();
      g.font = "500 " + size + 'px "Lexend"'; var w = g.measureText(text).width, x0 = (align || "center") === "left" ? x : align === "right" ? x - w : x - w / 2;
      if (progress !== undefined && progress < 1) { g.beginPath(); g.rect(x0 - 4, y - size, (w + 8) * progress, size * 2); g.clip(); }
      g.shadowColor = color; g.shadowBlur = 3; g.globalAlpha *= 0.96;
      S.words(g, text, x, y, size, color, align, 500);
      g.shadowBlur = 0; g.globalAlpha *= 0.3; g.fillStyle = tooth(g); g.fillRect(x0 - 2, y - size * 0.6, w + 4, size * 1.2);
      g.restore();
      return w;
    };
    // A slate board in a wooden frame, with a ledge, a stub of chalk, a felt eraser and the ghosts of old lessons.
    S.board = function (g, x, y, w, h, seed) {
      var r = rng(seed || 11);
      g.fillStyle = "#7A5434"; g.fillRect(x - 16, y - 16, w + 32, h + 32);
      g.fillStyle = SLATE; g.fillRect(x, y, w, h);
      g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
      for (var k = 0; k < 14; k++) {                    // smudges and half-erased marks
        g.globalAlpha = 0.018 + r() * 0.022; g.fillStyle = "#DDE5DF";
        g.beginPath(); g.ellipse(x + r() * w, y + r() * h, 30 + r() * 120, 8 + r() * 30, r() * 3, 0, Math.PI * 2); g.fill();
      }
      g.globalAlpha = 0.045; g.strokeStyle = "#E8ECE6"; g.lineWidth = 2;
      for (var q = 0; q < 6; q++) { var gx = x + r() * w, gy = y + r() * h; g.beginPath(); g.moveTo(gx, gy); for (var z = 0; z < 5; z++) { g.lineTo(gx + (r() - 0.3) * 80, gy + (r() - 0.5) * 40); } g.stroke(); }
      g.restore();
      g.fillStyle = "#6A4A2E"; g.fillRect(x - 20, y + h + 8, w + 40, 14);
      g.fillStyle = "#F4F0E6"; g.fillRect(x + w * 0.72, y + h + 2, 26, 7);
      g.fillStyle = "#4A4038"; g.fillRect(x + w * 0.82, y + h - 4, 54, 14); g.fillStyle = "#B9A27A"; g.fillRect(x + w * 0.82, y + h + 6, 54, 4);
    };
    // A figure in ink, walking from x0 toward x1 along the ground at y, from story time `start`. It moves at its gait's
    // own speed (so its feet stay planted), then comes to rest on both feet. Returns where it is and where its hand is.
    S.walker = function (g, o) {
      var kind = gait(o.kind || "walk"), s = (o.height || 150) / 95, vel = kind.speed * s, far = Math.abs(o.x1 - o.x0), dir = o.x1 >= o.x0 ? 1 : -1;
      var arrive = o.start + far / vel, moved = clamp((o.t - o.start) * vel, 0, far);
      var go = o.t < o.start ? 0 : o.t < arrive ? 1 : 1 - smoothStep(0, 0.45, o.t - arrive);
      var phase = (Math.min(o.t, arrive + 0.45) - o.start) / kind.period;
      var x = o.x0 + dir * moved, opts = {};
      for (var k in o) { opts[k] = o[k]; }
      opts.dir = o.face || dir;
      opts.go = go;
      var hand = inkFigure(g, x, o.y, kind.pose(Math.max(0, phase), go), opts);
      return { x: x, arrived: o.t >= arrive, hand: hand };
    };
    S.figure = function (g, x, y, o) { return inkFigure(g, x, y, gait((o && o.kind) || "walk").pose(0, 0), o); };
    S.mathWidth = function (key, h) { var m = S.maths[key]; return m ? h * m.ratio : 0; };
    // Draw a typeset piece of math: x is its left, y its middle, h its height. `reveal` writes it left to right.
    S.math = function (g, key, x, y, h, o) {
      o = o || {};
      var m = S.maths[key];
      if (!m) { throw new Error("The story draws math it did not list: " + key); }
      var w = h * m.ratio, reveal = o.reveal === undefined ? 1 : clamp(o.reveal), alpha = o.alpha === undefined ? 1 : o.alpha;
      if (reveal <= 0 || alpha <= 0) { return w; }
      g.save(); g.globalAlpha *= alpha;
      if (reveal < 1) { g.beginPath(); g.rect(x - 2, y - h, (w + 4) * reveal, h * 2); g.clip(); }
      if (o.chalk) { g.shadowColor = "rgba(244,240,230,0.45)"; g.shadowBlur = 3; }
      g.drawImage(m.img, x, y - h / 2, w, h);
      // Note the box at the opacity the math is drawn at, before the chalk's grain is laid over it at a lower one.
      if (reveal > 0.5) { note(g, key, x, y - h / 2, x + w, y + h / 2, g.globalAlpha, m.tight ? "math-tight" : "math"); }
      if (o.chalk) { g.shadowBlur = 0; g.globalAlpha *= 0.28; g.fillStyle = tooth(g); g.fillRect(x, y - h / 2, w, h); }
      g.restore();
      return w;
    };
    return S;
  }

  var DATA_IMAGE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
  function loadStoryImage(key, uri) {
    if (typeof uri !== "string" || !DATA_IMAGE.test(uri)) {
      return Promise.reject(new Error("Story image '" + key + "' must be an inlined PNG, JPEG or WebP data URI."));
    }
    var img = new Image();
    img.src = uri;
    return img.decode().then(function () { return { img: img, w: img.naturalWidth, h: img.naturalHeight }; });
  }
  // Typeset one piece of math as a picture. Every piece shares the same invisible fraction-height strut,
  // so a "+" drawn at the same height as a fraction keeps its true size next to it.
  function typeset(render, latex, color, strut) {
    var strutTex = strut === false ? "" : "\\vphantom{\\frac{1+1}{2+3}}";
    return render("{\\displaystyle " + strutTex + latex + "}", { displayMode: false, color: color }).then(function (r) {
      var svg = r.svgElement;
      if (/mjx-error|merror/.test(svg.outerHTML || "")) {
        throw new Error("MathJax could not typeset " + latex + ". Check the LaTeX.");
      }
      svg.setAttribute("xmlns", "http://www.w3.org/2000/svg"); svg.setAttribute("color", color); svg.style.color = color;
      var vb = svg.viewBox && svg.viewBox.baseVal, ratio = vb && vb.height ? vb.width / vb.height : 1.6;
      svg.setAttribute("width", String(400 * ratio)); svg.setAttribute("height", "400");
      var img = new Image();
      img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(new XMLSerializer().serializeToString(svg));
      return img.decode().then(function () { return { img: img, ratio: ratio, tight: strut === false }; });
    });
  }

  function escapeHtml(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
  // Split a caption string into plain text and inline LaTeX \(...\) segments for MathJax rendering.
  function captionSegments(text) {
    var out = [], rest = String(text || "");
    while (rest.length) {
      var open = rest.indexOf("\\(");
      if (open < 0) { out.push({ text: rest }); break; }
      var close = rest.indexOf("\\)", open + 2);
      if (close < 0) { out.push({ text: rest }); break; }
      if (open > 0) { out.push({ text: rest.slice(0, open) }); }
      out.push({ tex: rest.slice(open + 2, close).trim() });
      rest = rest.slice(close + 2);
    }
    return out;
  }
  function typesetCaption(render, text) {
    var parts = captionSegments(text);
    if (!parts.some(function (p) { return "tex" in p; })) { return Promise.resolve(escapeHtml(text)); }
    return Promise.all(parts.map(function (part) {
      if (!("tex" in part)) { return Promise.resolve(escapeHtml(part.text)); }
      return render("{\\displaystyle " + part.tex + "}", { displayMode: false, color: "currentColor" }).then(function (r) {
        var svg = r.svgElement;
        var html = (svg && svg.outerHTML) || (typeof XMLSerializer !== "undefined" ? new XMLSerializer().serializeToString(svg) : "");
        if (/mjx-error|merror/.test(html)) { throw new Error("MathJax could not typeset caption math " + part.tex + "."); }
        if (svg && svg.setAttribute) {
          if (!svg.getAttribute("width") && r.width) { svg.setAttribute("width", r.width + "ex"); }
          if (!svg.getAttribute("height") && r.height) { svg.setAttribute("height", r.height + "ex"); }
          svg.setAttribute("role", "img");
          svg.setAttribute("aria-label", part.tex);
          html = svg.outerHTML || new XMLSerializer().serializeToString(svg);
        }
        return '<span class="kit-cap-tex">' + html + "</span>";
      });
    })).then(function (bits) { return bits.join(""); });
  }

  // What a story shows that is not true or will not print: each piece of its math (spec.math, LaTeX whole) and each
  // caption of each step, in each language, read for an equation of numbers that does not hold and for LaTeX that
  // will not typeset. core: { typedWrong, texWrong } (Rust/WASM typedWrong + web/core.js texWrong); the page has neither.
  function storyNotes(spec, langs, core) {
    var out = [];
    if (!core || !core.typedWrong || !spec) { return out; }
    Object.keys(spec.math || {}).forEach(function (key) {
      var entry = spec.math[key], latex = String(Array.isArray(entry) ? entry[0] : entry), read = "\\(" + latex + "\\)";
      var shown = Array.isArray(entry) && entry[2] && entry[2].mistake === true;
      if (!shown) { core.typedWrong(read).forEach(function (said) { out.push("math " + key + " shows " + said + " (a mistake shown on purpose says { mistake: true })"); }); }
      core.texWrong(read).forEach(function (said) { out.push("math " + key + " has LaTeX that will not typeset: " + said); });
    });
    (spec.beats || []).forEach(function (beat, at) {
      (langs || []).forEach(function (l) {
        if (!beat || typeof beat[l] !== "string") { return; }
        core.typedWrong(beat[l]).forEach(function (said) { out.push("step " + (at + 1) + " (" + l + ") says " + said); });
        core.texWrong(beat[l]).forEach(function (said) { out.push("step " + (at + 1) + " (" + l + ") has LaTeX that will not typeset: " + said); });
      });
    });
    return out;
  }
  // The texts a story shows: each piece of its math, LaTeX whole, and each caption in each of langs. The build reads
  // them, and the page plays only these.
  function storyTexts(spec, langs) {
    var out = [];
    Object.keys((spec && spec.math) || {}).forEach(function (key) {
      var entry = spec.math[key];
      out.push(String(Array.isArray(entry) ? entry[0] : entry));
    });
    ((spec && spec.beats) || []).forEach(function (beat) {
      (langs || []).forEach(function (l) { if (beat && typeof beat[l] === "string") { out.push(beat[l]); } });
    });
    return out;
  }

  /* ---------- the player ---------- */
  function Player(opts) {
    this.opts = opts; this.langs = opts.langs || ["en"]; this.lang = opts.lang || this.langs[0];
    this.state = "loading"; this.paused = false; this.step = 0; this.total = null;
    this.problems = []; this.error = null;
    this.t = 0; this.last = 0; this.motion = []; this.captions = [];
  }
  Player.prototype.emit = function () {
    if (this.opts.onState) {
      this.opts.onState({ state: this.state, step: this.step, total: this.total, problems: this.problems.slice(),
        error: this.error, paused: this.paused });
    }
  };
  Player.prototype.fail = function (message) { this.error = message; this.state = "stopped"; this.emit(); throw new Error(message); };
  // A story that cannot start says why and stops: what is wrong comes back as a refusal, which the page catches and
  // shows, and is never thrown at the page, which would stop the rest of it from starting.
  Player.prototype.start = function () {
    try { return this.begin(); } catch (error) { return Promise.reject(error); }
  };
  Player.prototype.begin = function () {
    var self = this, stage = this.opts.stage;
    var S = this.S = makeKit(this.opts.values);
    var spec;
    try { spec = this.opts.lesson(S); } catch (e) { return Promise.reject(this.fail("The story could not be read: " + e.message)); }
    if (!spec || !Array.isArray(spec.beats) || !spec.beats.length || typeof spec.draw !== "function") {
      return Promise.reject(this.fail("A story must return beats, camera, math and draw."));
    }
    spec.beats.forEach(function (b, i) {
      var missing = self.langs.filter(function (l) { return !b[l]; });
      if (!(b.dur > 0) || missing.length) {
        self.fail("Step " + (i + 1) + " needs a length and a caption in each of the pack's languages" + (missing.length ? " (missing " + missing.join(", ") + ")" : "") + ".");
      }
    });
    // The build read each piece of math and each caption. One made as the story plays was never read.
    var read = new Set(this.opts.read || []);
    var unread = storyTexts(spec, this.langs).filter(function (text) { return !read.has(text); });
    if (unread.length) {
      return Promise.reject(this.fail("The story was about to show a text the page's build did not read: " + unread.map(function (text) { return JSON.stringify(text); }).join("; ") +
        ". A story shows what its code writes the same way each time it plays, with its math from checked."));
    }
    this.spec = spec; this.list = starts(spec.beats); this.total = spec.beats.length;
    this.length = this.list[this.list.length - 1] + spec.beats[spec.beats.length - 1].dur;
    var canvas = this.canvas = document.createElement("canvas");
    canvas.setAttribute("role", "img"); canvas.setAttribute("aria-label", "Story lesson");
    canvas.style.width = "100%"; canvas.style.height = "100%";
    stage.innerHTML = ""; stage.appendChild(canvas);
    var controls = stage.parentNode && stage.parentNode.querySelector(".kit-controls");
    if (controls) {
      var scrub = this.scrub = document.createElement("input");
      scrub.type = "range"; scrub.min = "0"; scrub.max = "1000"; scrub.value = "0"; scrub.setAttribute("aria-label", "Time in the story");
      scrub.style.flex = "1"; scrub.style.minWidth = "140px";
      scrub.addEventListener("input", function () { self.seek(Number(scrub.value) / 1000 * self.length); });
      controls.appendChild(scrub);
      // The look: the same story drawn flat, as a sketch, or in cut paper. A teacher can switch while it plays.
      var looks = this.lookButtons = document.createElement("span");
      looks.setAttribute("role", "group"); looks.setAttribute("aria-label", "Look"); looks.style.display = "inline-flex"; looks.style.gap = "4px";
      LOOKS.forEach(function (name) {
        var b = document.createElement("button"); b.type = "button"; b.dataset.look = name;
        b.textContent = { flat: "Flat", sketch: "Sketch", paper: "Paper" }[name];
        b.addEventListener("click", function () { self.setLook(name); });
        looks.appendChild(b);
      });
      controls.appendChild(looks);
    }
    var fonts = document.fonts && document.fonts.load ? Promise.all([document.fonts.load('600 24px "Lexend"'), document.fonts.load('400 24px "Lexend"')]).catch(function () {}) : Promise.resolve();
    var load = window.KitTypeset.load();
    var asked = /[?&]look=(\w+)/.exec(location.search || "");
    var first = this.setLook(lookOf(asked ? asked[1] : spec.look));
    return Promise.all([fonts, load, first]).then(function (parts) {
      var render = parts[1], math = spec.math || {}, imgs = spec.images || {};
      var mathJobs = Object.keys(math).map(function (key) {
        var options = math[key][2] || {};
        return typeset(render, math[key][0], math[key][1], options.strut).then(function (m) { S.maths[key] = m; });
      });
      var imgJobs = Object.keys(imgs).map(function (key) {
        return loadStoryImage(key, imgs[key]).then(function (loaded) { S.images[key] = loaded; });
      });
      self.captions = spec.beats.map(function () { return {}; });
      var captionJobs = [];
      spec.beats.forEach(function (beat, idx) {
        self.langs.forEach(function (l) {
          captionJobs.push(typesetCaption(render, beat[l]).then(function (html) { self.captions[idx][l] = html; }));
        });
      });
      return Promise.all(mathJobs.concat(imgJobs).concat(captionJobs));
    }).then(function () {
      self.fit();
      self.fitCaption();
      var onResize = function () { self.fit(); self.fitCaption(); };
      if (window.ResizeObserver) { new ResizeObserver(onResize).observe(stage); }
      window.addEventListener("resize", onResize);
      self.check();
      self.state = "playing"; self.paused = false; self.seek(0);
      // Story time runs on a timer, so it keeps time even where the browser draws few frames; drawing follows the screen.
      var clock = function () {
        var a = performance.now() / 1000;
        if (self.state === "playing" && !self.paused) {
          self.t += Math.min(0.25, a - (self.last || a));
          if (self.t >= self.length) { self.t = self.length; self.state = "done"; self.emit(); }
          self.sync();
        }
        self.last = a;
      };
      setInterval(clock, 50);
      var draw = function (now) { clock(); self.frame(self.canvas.getContext("2d"), self.t, now / 1000); requestAnimationFrame(draw); };
      requestAnimationFrame(draw);
    }).catch(function (e) {
      if (!self.error) { self.error = e.message || String(e); self.state = "stopped"; self.emit(); }
      throw e;
    });
  };
  // Switch the look. Sketch needs Rough.js, loaded from jsdelivr the first time it is asked for.
  Player.prototype.setLook = function (name) {
    var self = this, S = this.S;
    name = lookOf(name);
    var ready = name === "sketch" && !S.rough
      ? import(ROUGH).then(function (m) { S.rough = m.default || m; }, function () { name = "flat"; })
      : Promise.resolve();
    return ready.then(function () {
      S.look = name;
      if (self.lookButtons) { Array.prototype.forEach.call(self.lookButtons.children, function (b) { b.setAttribute("aria-pressed", String(b.dataset.look === name)); }); }
      if (document.documentElement) { document.documentElement.dataset.kitLook = name; }
    });
  };
  Player.prototype.fit = function () {
    var r = this.opts.stage.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (r.width > 0) {
      var nw = Math.round(r.width * dpr), nh = Math.round(r.width * 9 / 16 * dpr);
      if (this.canvas.width !== nw || this.canvas.height !== nh) {
        this.canvas.width = nw; this.canvas.height = nh;
        if (this.spec && this.state !== "loading") { this.frame(this.canvas.getContext("2d"), this.t, performance.now() / 1000); }
      }
    }
  };
  // Measure the tallest beat caption up front so the caption dock never jumps or clips stacked fractions mid-story.
  Player.prototype.fitCaption = function () {
    var box = this.opts.caption, self = this;
    if (!box || !this.captions || !this.captions.length) { return; }
    var saved = box.innerHTML, tallest = 0;
    box.style.minHeight = "";
    this.captions.forEach(function (rendered, idx) {
      var b = self.spec.beats[idx];
      box.innerHTML = self.shown().map(function (l, k) {
        var body = rendered && rendered[l] !== undefined ? rendered[l] : escapeHtml(b[l]);
        return '<p lang="' + l + '"' + (k > 0 ? ' class="second"' : "") + ">" + body + "</p>";
      }).join("");
      tallest = Math.max(tallest, Math.ceil(box.getBoundingClientRect().height));
    });
    box.innerHTML = saved;
    if (tallest > 0) { box.style.minHeight = tallest + "px"; }
  };
  Player.prototype.frame = function (g, t, a) {
    var cam = cameraAt(this.spec.camera, t);
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, g.canvas.width, g.canvas.height);
    g.scale(g.canvas.width / W, g.canvas.height / H);
    this.S.lang = this.shown()[0];      // also as S.lang, for helpers that draw words outside draw()
    try { this.spec.draw(g, t, a, this.S.lang, cam); } finally { g.restore(); }
  };
  // Before playing: for every step, how much moves in half a second (never nothing), and where words land.
  Player.prototype.check = function () {
    var off = document.createElement("canvas"); off.width = 320; off.height = 180;
    var g = off.getContext("2d", { willReadFrequently: true }), self = this, seen = {};
    this.motion = this.spec.beats.map(function (b, i) {
      var least = 1;
      for (var k = 1; k < 8; k++) {
        var t = self.list[i] + b.dur * k / 8;
        self.S.boxes = [];
        self.frame(g, t + 0.3, t + 0.3);
        var later = self.S.boxes;
        self.S.boxes = [];
        self.frame(g, t, t);
        layoutProblems(resting(self.S.boxes, later), { w: W, h: H }).forEach(function (p) {
          var id = i + p.kind + p.what.join("|");
          if (!seen[id]) { seen[id] = true; self.problems.push({ step: i + 1, kind: p.kind, what: p.what }); }
        });
        self.S.boxes = null;
        var A = g.getImageData(0, 0, 320, 180).data;
        self.frame(g, t + 0.5, t + 0.5);
        var B = g.getImageData(0, 0, 320, 180).data, changed = 0;
        for (var p = 0; p < A.length; p += 4) { if (Math.abs(A[p] - B[p]) + Math.abs(A[p + 1] - B[p + 1]) + Math.abs(A[p + 2] - B[p + 2]) > 24) { changed++; } }
        least = Math.min(least, changed / (A.length / 4));
      }
      var percent = Math.round(least * 1000) / 10;
      if (percent < STILL) { self.problems.push({ step: i + 1, kind: "too still", what: ["only " + percent + "% of the picture moves"] }); }
      return percent;
    });
    if (document.documentElement) { document.documentElement.dataset.kitMotion = this.motion.join(","); }
  };
  Player.prototype.sync = function () {
    var i = beatAt(this.list, Math.min(this.t, this.length - 1e-3)), b = this.spec.beats[i];
    if (this.step !== i + 1 || this.captionLang !== this.lang) {
      this.step = i + 1; this.captionLang = this.lang;
      var rendered = this.captions && this.captions[i];
      this.opts.caption.innerHTML = this.shown().map(function (l, k) {
        var body = rendered && rendered[l] !== undefined ? rendered[l] : escapeHtml(b[l]);
        return '<p lang="' + l + '"' + (k > 0 ? ' class="second"' : "") + ">" + body + "</p>";
      }).join("");
      this.emit();
    }
    if (this.scrub) { this.scrub.value = String(Math.round(this.t / this.length * 1000)); }
  };
  Player.prototype.seek = function (t) {
    this.t = clamp(t, 0, this.length);
    if (this.state === "done" && this.t < this.length) { this.state = "playing"; this.paused = true; }
    this.step = 0; this.sync(); this.emit();
  };
  Player.prototype.play = function () { if (this.state === "done") { return this.restart(); } this.state = "playing"; this.paused = false; this.emit(); };
  Player.prototype.pause = function () { this.paused = true; this.emit(); };
  Player.prototype.restart = function () { this.state = "playing"; this.paused = false; this.seek(0); };
  Player.prototype.stepNext = function () {
    var i = beatAt(this.list, this.t);
    this.paused = true; this.seek(i + 1 < this.list.length ? this.list[i + 1] : this.length);
  };
  Player.prototype.back = function () {
    var i = beatAt(this.list, this.t);
    this.paused = true; this.seek(this.t - this.list[i] > 1 ? this.list[i] : this.list[Math.max(0, i - 1)]);
  };
  Player.prototype.setLang = function (lang) { this.lang = lang; this.fitCaption(); this.sync(); };
  // The languages on screen now: one, or the pack's two side by side.
  Player.prototype.shown = function () { return this.lang === "both" ? this.langs : [this.lang]; };

  return { Player: Player, makeKit: makeKit, storyNotes: storyNotes, storyTexts: storyTexts, captionSegments: captionSegments, typesetCaption: typesetCaption, cameraAt: cameraAt, starts: starts, beatAt: beatAt, layoutProblems: layoutProblems, resting: resting, ease: ease,
    outline: outline, cutEdge: cutEdge, lookOf: lookOf, LOOKS: LOOKS, gait: gait, scumbleRuns: scumbleRuns, runsDrawn: runsDrawn };
});

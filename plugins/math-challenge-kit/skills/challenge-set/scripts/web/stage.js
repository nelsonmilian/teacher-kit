// The story stage: plays a story lesson drawn on a canvas, with a living world, a camera and checked math.
//
// A story is one function:  export default function story(S) { return { beats, camera, math, draw } }
//   beats   [{ dur, en, es }]            the steps; each lasts `dur` seconds and has a caption in both languages
//   camera  [[t, x, y, zoom, "ease"]]    where the camera looks at story time t (world is 1280 x 720 at zoom 1)
//   math    { key: [latex, colour] }     every piece of math the story draws, typeset once by manim-web
//   draw(g, t, a, lang, cam)             draws one frame: t is story time, a is ambient time (it keeps going when
//                                        paused, so the world stays alive), cam is the camera at t
//   S is the kit: S.F (exact fractions) and S.confirm(true, "words") to check every number before it is shown;
//   S.ease, S.span, S.clamp, S.lerp, S.rng; S.layer for parallax; S.poly, S.rrect, S.circle; S.words and S.math
//   (both measured by the layout check); S.mathWidth.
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
  var MANIM_WEB = "https://cdn.jsdelivr.net/npm/manim-web@0.42.0/dist/manim-web.browser.js";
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

  // Words and math on screen: any two on top of each other, and any cut by the edge of the stage.
  function layoutProblems(boxes, stage) {
    var found = [], TOUCH = 4;
    boxes.forEach(function (b, i) {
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

  /* ---------- the kit a story draws with ---------- */
  function makeKit(core) {
    var S = { F: core && core.F, ease: ease, clamp: clamp, lerp: lerp, span: span, rng: rng, W: W, H: H,
      confirmed: [], failed: [], boxes: null, maths: {} };
    S.confirm = function (ok, words) { (ok ? S.confirmed : S.failed).push(String(words)); return ok; };
    // A layer `depth` deep moves that fraction of the camera's move: 0 is the far sky, 1 is the ground the story is on.
    S.layer = function (g, cam, depth, fn) {
      g.save();
      var z = 1 + (cam.z - 1) * depth;
      g.translate(W / 2, H / 2); g.scale(z, z); g.translate(-(W / 2 + (cam.x - W / 2) * depth), -(H / 2 + (cam.y - H / 2) * depth));
      fn(); g.restore();
    };
    S.poly = function (g, pts) { g.beginPath(); pts.forEach(function (p, i) { if (i) { g.lineTo(p[0], p[1]); } else { g.moveTo(p[0], p[1]); } }); g.closePath(); g.fill(); };
    S.rrect = function (g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
    S.circle = function (g, x, y, r) { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
    // Remember where a word or a piece of math lands on the stage, for the layout check.
    function note(g, what, x0, y0, x1, y1, alpha) {
      if (!S.boxes || alpha < 0.5) { return; }
      var m = g.getTransform(), scale = g.canvas.width / W;
      var xs = [], ys = [];
      [[x0, y0], [x1, y0], [x0, y1], [x1, y1]].forEach(function (p) { xs.push((m.a * p[0] + m.c * p[1] + m.e) / scale); ys.push((m.b * p[0] + m.d * p[1] + m.f) / scale); });
      S.boxes.push({ what: what, x0: Math.min.apply(null, xs), y0: Math.min.apply(null, ys), x1: Math.max.apply(null, xs), y1: Math.max.apply(null, ys) });
    }
    S.words = function (g, text, x, y, size, color, align, weight) {
      align = align || "center";
      g.font = (weight || 600) + " " + size + 'px "Lexend"'; g.fillStyle = color; g.textAlign = align; g.textBaseline = "middle";
      g.fillText(text, x, y);
      var w = g.measureText(text).width, x0 = align === "left" ? x : align === "right" ? x - w : x - w / 2;
      note(g, text, x0, y - size * 0.55, x0 + w, y + size * 0.55, g.globalAlpha);
      return w;
    };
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
      g.drawImage(m.img, x, y - h / 2, w, h);
      if (reveal > 0.5) { note(g, key, x, y - h / 2, x + w, y + h / 2, g.globalAlpha); }
      g.restore();
      return w;
    };
    return S;
  }

  // Typeset one piece of math as a picture. Every piece shares the same invisible fraction-height strut,
  // so a "+" drawn at the same height as a fraction keeps its true size next to it.
  function typeset(M, latex, color) {
    return M.renderLatexToSVG("{\\displaystyle \\vphantom{\\frac{1+1}{2+3}}" + latex + "}", { displayMode: false, color: color }).then(function (r) {
      var svg = r.svgElement;
      if (/mjx-error|merror/.test(svg.outerHTML || "")) {
        throw new Error("manim-web could not typeset " + latex + ". It does not support \\color: give each piece of math one colour.");
      }
      svg.setAttribute("xmlns", "http://www.w3.org/2000/svg"); svg.setAttribute("color", color); svg.style.color = color;
      var vb = svg.viewBox && svg.viewBox.baseVal, ratio = vb && vb.height ? vb.width / vb.height : 1.6;
      svg.setAttribute("width", String(400 * ratio)); svg.setAttribute("height", "400");
      var img = new Image();
      img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(new XMLSerializer().serializeToString(svg));
      return img.decode().then(function () { return { img: img, ratio: ratio }; });
    });
  }

  function escapeHtml(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }

  /* ---------- the player ---------- */
  function Player(opts) {
    this.opts = opts; this.lang = opts.lang || "both";
    this.state = "loading"; this.paused = false; this.step = 0; this.total = null;
    this.problems = []; this.confirmed = []; this.error = null;
    this.t = 0; this.last = 0; this.motion = [];
  }
  Player.prototype.emit = function () {
    if (this.opts.onState) {
      this.opts.onState({ state: this.state, step: this.step, total: this.total, problems: this.problems.slice(),
        confirmed: this.confirmed.slice(), error: this.error, paused: this.paused });
    }
  };
  Player.prototype.fail = function (message) { this.error = message; this.state = "stopped"; this.emit(); throw new Error(message); };
  Player.prototype.start = function () {
    var self = this, stage = this.opts.stage;
    var S = this.S = makeKit(this.opts.core);
    var spec;
    try { spec = this.opts.lesson(S); } catch (e) { return Promise.reject(this.fail("The story could not be read: " + e.message)); }
    if (!spec || !Array.isArray(spec.beats) || !spec.beats.length || typeof spec.draw !== "function") {
      return Promise.reject(this.fail("A story must return beats, camera, math and draw."));
    }
    spec.beats.forEach(function (b, i) { if (!(b.dur > 0) || !b.en || !b.es) { self.fail("Step " + (i + 1) + " needs a length and a caption in both languages."); } });
    this.confirmed = S.confirmed.slice();
    if (S.failed.length) { return Promise.reject(this.fail("A number in this story is not true: " + S.failed.join("; "))); }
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
    }
    var fonts = document.fonts && document.fonts.load ? Promise.all([document.fonts.load('600 24px "Lexend"'), document.fonts.load('400 24px "Lexend"')]).catch(function () {}) : Promise.resolve();
    var load = window.KitLesson && window.KitLesson.loadManim ? window.KitLesson.loadManim() : import(MANIM_WEB);
    return Promise.all([fonts, load]).then(function (parts) {
      var M = parts[1], math = spec.math || {};
      return Promise.all(Object.keys(math).map(function (key) {
        return typeset(M, math[key][0], math[key][1]).then(function (m) { S.maths[key] = m; });
      }));
    }).then(function () {
      self.fit();
      if (window.ResizeObserver) { new ResizeObserver(function () { self.fit(); }).observe(stage); }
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
      var draw = function (now) { self.frame(self.canvas.getContext("2d"), self.t, now / 1000); requestAnimationFrame(draw); };
      requestAnimationFrame(draw);
    }).catch(function (e) {
      if (!self.error) { self.error = e.message || String(e); self.state = "stopped"; self.emit(); }
      throw e;
    });
  };
  Player.prototype.fit = function () {
    var r = this.opts.stage.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (r.width > 0) { this.canvas.width = Math.round(r.width * dpr); this.canvas.height = Math.round(r.width * 9 / 16 * dpr); }
  };
  Player.prototype.frame = function (g, t, a) {
    var cam = cameraAt(this.spec.camera, t);
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, g.canvas.width, g.canvas.height);
    g.scale(g.canvas.width / W, g.canvas.height / H);
    try { this.spec.draw(g, t, a, this.lang === "es" ? "es" : "en", cam); } finally { g.restore(); }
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
      var lines = [];
      if (this.lang !== "es") { lines.push('<p lang="en">' + escapeHtml(b.en) + "</p>"); }
      if (this.lang !== "en") { lines.push('<p lang="es"' + (this.lang === "both" ? ' class="second"' : "") + ">" + escapeHtml(b.es) + "</p>"); }
      this.opts.caption.innerHTML = lines.join("");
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
  Player.prototype.setLang = function (lang) { this.lang = lang; this.sync(); };

  return { Player: Player, cameraAt: cameraAt, starts: starts, beatAt: beatAt, layoutProblems: layoutProblems, resting: resting, ease: ease, MANIM_WEB: MANIM_WEB };
});

// The lesson player: runs a teaching animation written with manim-web, step by step.
//
// A lesson is one function:  async function lesson(k, M) { ... }
//   M is manim-web (MathTex, Square, VGroup, Write, FadeIn, ... as in Manim).
//   k is the kit:
//     await k.tex(latex, {color, size})      typeset LaTeX into a MathTex, ready to place and show
//     await k.label(text, [text2], opts)     a word or two in the picture, one text per pack language, in langs order
//     await k.show(mobject, "write"|"fade"|"create")
//     await k.morph(from, to, {by: "shapes"|"tex"})   turn one equation into the next; returns `to`
//     await k.play(...animations)            any manim-web animations
//     await k.say(text, [text2])             the caption for this step, one per pack language; every say() is one step
//     k.confirm(trueOrFalse, "words")        stop the lesson before it shows something untrue
//     k.value(F(7, 5), "mixed")              a checked value written as LaTeX
//     k.F, k.colors, k.scene, k.decorate(mobject)   (decorate: allowed to overlap what it marks)
//
// Nothing here downloads anything except manim-web itself, from jsdelivr.
(function () {
  "use strict";

  var MANIM_WEB = "https://cdn.jsdelivr.net/npm/manim-web@0.42.0/dist/manim-web.browser.js";
  var FRAME = { x: 7, y: 4 };       // half of Manim's 14 x 8 frame
  var EDGE = 0.08, TOUCHING = 0.06;
  // World units (the stage is 8 tall). A line of digits at the smallest allowed size measures about 0.27; the
  // fault this guards against left equations 0.01 tall. Anything under 0.2 cannot be read from the back of a room.
  var SMALLEST = 0.2;

  function Abort() { this.message = "stopped"; }

  function loadManim() {
    if (!loadManim.promise) { loadManim.promise = import(MANIM_WEB); }
    return loadManim.promise;
  }

  function readingTime(texts) {
    var words = Math.max.apply(null, texts.map(function (t) { return String(t || "").split(/\s+/).length; }));
    return Math.max(2.2, words * 0.42);
  }

  // Room below a word. manim-web 0.42.0 sizes a word's image as (lineHeight + 0.4) x its drawing size and draws the
  // letters from 0.2 x that size down. Browsers set letters at slightly different heights, and in some the bottoms of
  // g, j, p, q and y fall outside the image and are cut flat. Given the image height, its line height and where the ink
  // ends (measured in the browser drawing it), this returns the line height that holds the ink, or null if it fits.
  function roomBelow(o) {
    var size = o.height / (o.lineHeight + 0.4), need = o.inkBottom + 0.08 * size;
    if (o.height >= need) { return null; }
    return Math.ceil((need / size - 0.4) * 100) / 100 + 0.05;
  }
  // Where a manim-web word's ink ends, measured with the same font in this browser; null if it cannot be measured.
  function inkOf(m) {
    var canvas = m && m._canvas, ctx = canvas && canvas.getContext && canvas.getContext("2d");
    if (!ctx || !m._buildFontString || !ctx.measureText) { return null; }
    var lineHeight = m._lineHeight || 1.2, size = canvas.height / (lineHeight + 0.4);
    ctx.save(); ctx.font = m._buildFontString(); ctx.textBaseline = "top";
    var metrics = ctx.measureText(String(m.text !== undefined ? m.text : m._text || ""));
    ctx.restore();
    if (!metrics || !isFinite(metrics.actualBoundingBoxDescent)) { return null; }
    return { height: canvas.height, lineHeight: lineHeight, inkBottom: 0.2 * size + metrics.actualBoundingBoxDescent };
  }

  function describe(mobject) {
    if (mobject.getLatex) { try { return mobject.getLatex(); } catch (e) { /* not rendered */ } }
    if (mobject.text) { return String(mobject.text); }
    if (mobject.__kitName) { return mobject.__kitName; }
    return "a shape";
  }

  // opts: { stage, caption, lesson, colors, core, lang, langs, onState(state) }
  // langs: the pack's one or two languages. lang: the one being shown, or "both".
  function Player(opts) {
    this.opts = opts;
    this.langs = opts.langs || ["en"];
    this.lang = opts.lang || this.langs[0];
    this.token = 0;
    this.step = 0;
    this.total = null;
    this.state = "loading";
    this.problems = [];
    this.confirmed = [];
    this.paused = false;
    this.target = 0;
    this.fast = false;
    this.resume = null;
    this.error = null;
  }

  Player.prototype.emit = function () {
    if (this.opts.onState) {
      this.opts.onState({ state: this.state, step: this.step, total: this.total, problems: this.problems.slice(),
        confirmed: this.confirmed.slice(), error: this.error, paused: this.paused });
    }
  };

  Player.prototype.start = function () {
    var self = this;
    return loadManim().then(function (M) {
      self.M = M;
      var stage = self.opts.stage, width = stage.clientWidth || 960;
      self.scene = new M.Scene(stage, { width: width, height: Math.round(width * 9 / 16), backgroundColor: self.opts.colors.background });
      self.fitObserver();
      return document.fonts && document.fonts.load ? Promise.all([document.fonts.load('500 32px "Lexend"'), document.fonts.load('600 32px "Lexend"')]).catch(function () {}) : null;
    }).then(function () { return self.run(0, false); });
  };

  Player.prototype.fitObserver = function () {
    var self = this;
    if (typeof ResizeObserver === "undefined") { return; }
    new ResizeObserver(function () {
      var width = self.opts.stage.clientWidth;
      if (width > 0 && self.scene && self.scene.resize) { self.scene.resize(width, Math.round(width * 9 / 16)); }
    }).observe(self.opts.stage);
  };

  // Run the lesson from the start. With target > 0 it skips ahead instantly to that step and waits there.
  Player.prototype.run = function (target, paused) {
    var self = this, token = ++this.token;
    if (this.resume) { var r = this.resume; this.resume = null; r(); }
    this.scene.clear();
    this.step = 0;
    this.target = target;
    this.fast = target > 0;
    this.paused = paused;
    this.problems = [];
    this.confirmed = [];
    this.error = null;
    this.state = "playing";
    this.setCaption("", "");
    this.emit();
    var k = this.kit(token);
    return Promise.resolve().then(function () { return self.opts.lesson(k, self.M); }).then(function () {
      if (token !== self.token) { return; }
      self.total = self.step;
      self.state = "done";
      self.emit();
    }, function (error) {
      if (error instanceof Abort || token !== self.token) { return; }
      self.state = "stopped";
      self.error = error && error.message || String(error);
      self.emit();
    });
  };

  // The languages on screen now: one, or the pack's two side by side.
  Player.prototype.shown = function () { return this.lang === "both" ? this.langs : [this.lang]; };
  // A text per pack language, given in langs order. Extra texts (a lesson written for two, in a one-language pack) are left out.
  Player.prototype.texts = function (given, what) {
    var self = this;
    if (given.length < this.langs.length) {
      throw new Error(what + " needs a text in each of the pack's languages, in this order: " + this.langs.join(", ") + ".");
    }
    var out = {};
    this.langs.forEach(function (l, i) { out[l] = given[i]; });
    return out;
  };
  Player.prototype.setCaption = function (texts) {
    var box = this.opts.caption;
    this.caption = texts;
    box.innerHTML = this.shown().map(function (l, i) {
      return texts[l] ? '<p lang="' + l + '"' + (i > 0 ? ' class="second"' : "") + ">" + escapeHtml(texts[l]) + "</p>" : "";
    }).join("");
  };

  function escapeHtml(text) { return String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }

  // Look at what is on the stage: text on top of other text, or anything running off the frame.
  Player.prototype.layoutCheck = function () {
    var self = this, items = [], inside = new Set();
    // Animating a part of a group (Indicate on one ball, say) can list that part on the stage as well.
    // A part sits inside its group by design, so anything inside another object on the stage is skipped.
    function collect(m) { (m.submobjects || []).forEach(function (child) { inside.add(child); collect(child); }); }
    this.scene.mobjects.forEach(collect);
    this.scene.mobjects.forEach(function (m) {
      if (m.__kitDecoration || m.opacity === 0 || inside.has(m)) { return; }
      var b;
      try { b = m.getBounds(); } catch (e) { return; }
      if (!b || !isFinite(b.min.x) || (b.max.x - b.min.x) < 1e-3 && (b.max.y - b.min.y) < 1e-3) { return; }
      items.push({ m: m, b: b });
    });
    items.forEach(function (one, i) {
      var isWords = one.m.getLatex || one.m.text !== undefined;
      var ink = isWords && inkOf(one.m);
      if (ink && roomBelow(ink)) {
        self.problems.push({ step: self.step, kind: "cut off", what: [describe(one.m)] });
      }
      if (isWords && (one.b.max.y - one.b.min.y) < SMALLEST) {
        self.problems.push({ step: self.step, kind: "too small", what: [describe(one.m)] });
      }
      if (one.b.min.x < -FRAME.x + EDGE || one.b.max.x > FRAME.x - EDGE || one.b.min.y < -FRAME.y + EDGE || one.b.max.y > FRAME.y - EDGE) {
        self.problems.push({ step: self.step, kind: "off screen", what: [describe(one.m)] });
      }
      items.slice(i + 1).forEach(function (two) {
        var dx = Math.min(one.b.max.x, two.b.max.x) - Math.max(one.b.min.x, two.b.min.x);
        var dy = Math.min(one.b.max.y, two.b.max.y) - Math.max(one.b.min.y, two.b.min.y);
        if (dx > TOUCHING && dy > TOUCHING) { self.problems.push({ step: self.step, kind: "overlap", what: [describe(one.m), describe(two.m)] }); }
      });
    });
  };

  Player.prototype.kit = function (token) {
    var self = this, M = this.M, core = this.opts.core;
    function live() { if (token !== self.token) { throw new Abort(); } }
    function speed(animations) {
      if (!self.fast) { return animations; }
      animations.forEach(function (a) {
        try { a.duration = 0.001; } catch (e) { /* read-only */ }
        if (a.duration !== 0.001) { try { Object.defineProperty(a, "duration", { value: 0.001, configurable: true }); } catch (e2) { /* keep */ } }
      });
      return animations;
    }
    var k = {
      M: M, F: core.F, scene: self.scene, colors: self.opts.colors,
      get lang() { return self.lang; },
      get langs() { return self.langs.slice(); },
      value: function (value, form) { return core.tex(value, form); },
      confirm: function (statement, words) {
        live();
        if (statement !== true) { throw new Error("The lesson was about to show something untrue: " + words); }
        self.confirmed.push(words);
      },
      tex: function (latex, o) {
        o = o || {};
        // manim-web measures equations in points; 48 is ordinary text. `size` scales that: 1.5 is half as big again.
        var m = new M.MathTex({ latex: latex, color: o.color || self.opts.colors.ink, fontSize: 48 * (o.size || 1) });
        return Promise.resolve(m.waitForRender && m.waitForRender()).then(function () { live(); return m; });
      },
      label: function () {
        var given = Array.prototype.slice.call(arguments);
        var o = given.length && typeof given[given.length - 1] === "object" ? given.pop() : {};
        var texts = self.texts(given, "k.label");
        var words = self.shown().map(function (l) { return texts[l]; }).join(" / ");
        // Semibold: at the medium weight the thin tails of g, j, p, q and y fade on a projected stage ("Monday" reads "Mondav").
        function draw(lineHeight) {
          return new M.Text({ text: words, fontSize: o.size || 30, color: o.color || self.opts.colors.ink, fontFamily: "Lexend", fontWeight: "600", lineHeight: lineHeight });
        }
        var m = draw(1.2), ink = inkOf(m), taller = ink && roomBelow(ink);
        if (taller) { m = draw(taller); }
        m.__kitName = words;
        return Promise.resolve(m.waitForRender && m.waitForRender()).then(function () { live(); return m; });
      },
      decorate: function (m) { m.__kitDecoration = true; return m; },
      add: function () { live(); self.scene.add.apply(self.scene, arguments); },
      remove: function () { live(); self.scene.remove.apply(self.scene, arguments); },
      play: function () {
        live();
        var animations = speed(Array.prototype.slice.call(arguments));
        return self.scene.play.apply(self.scene, animations).then(live);
      },
      wait: function (seconds) {
        live();
        if (self.fast) { return Promise.resolve(); }
        return self.scene.wait(seconds === undefined ? 1 : seconds).then(live);
      },
      show: function (m, how, o) {
        var A = how === "fade" ? M.FadeIn : how === "create" ? M.Create : M.Write;
        return k.play(new A(m, { duration: (o && o.duration) || 1 }));
      },
      // Turn one equation into the next. manim-web leaves the reshaped old equation and loose copies of the
      // new parts on the stage, so the stage is put right afterwards: only `to` remains in their place.
      morph: function (from, to, o) {
        o = o || {};
        live();
        var before = new Set(self.scene.mobjects);
        var A = o.by === "tex" ? M.TransformMatchingTex : M.TransformMatchingShapes;
        var options = { duration: o.duration || 1.4 };
        if (o.by === "tex") { options.transformMismatches = true; }
        return k.play(new A(from, to, options)).then(function () {
          self.scene.mobjects.forEach(function (m) { if (!before.has(m) && m !== to) { self.scene.remove(m); } });
          self.scene.remove(from);
          self.scene.add(to);
          return to;
        });
      },
      say: function () {
        live();
        var texts = self.texts(Array.prototype.slice.call(arguments), "k.say");
        self.step += 1;
        self.setCaption(texts);
        self.layoutCheck();
        if (self.fast) {
          if (self.step < self.target) { return Promise.resolve(); }
          self.fast = false;
        }
        self.emit();
        var hold = self.fast ? Promise.resolve() : new Promise(function (done) { setTimeout(done, readingTime(self.shown().map(function (l) { return texts[l]; })) * 1000); });
        return hold.then(function () {
          live();
          if (!self.paused) { return null; }
          self.state = "paused";
          self.emit();
          return new Promise(function (go) { self.resume = go; }).then(function () { live(); self.state = "playing"; self.emit(); });
        });
      }
    };
    return k;
  };

  Player.prototype.play = function () { this.paused = false; if (this.state === "done") { return this.run(0, false); } this.next(); };
  Player.prototype.pause = function () { this.paused = true; this.emit(); };
  Player.prototype.next = function () {
    if (this.state === "done") { return; }
    if (this.resume) { var r = this.resume; this.resume = null; r(); }
  };
  Player.prototype.stepNext = function () { this.paused = true; this.next(); };
  Player.prototype.back = function () { return this.run(Math.max(1, this.step - 1), true); };
  Player.prototype.restart = function () { return this.run(0, false); };
  Player.prototype.setLang = function (lang) {
    this.lang = lang;
    if (this.caption) { this.setCaption(this.caption); }
    // Words drawn in the picture change language too, so the lesson is redrawn at the same step.
    if (this.scene && this.step > 0) { return this.run(this.step, this.paused || this.state === "paused" || this.state === "done"); }
  };

  window.KitLesson = { Player: Player, loadManim: loadManim, MANIM_WEB: MANIM_WEB, roomBelow: roomBelow };
})();

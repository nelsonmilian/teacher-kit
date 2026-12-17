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
//     k.shader({width, height, at, inputs, code})   a picture painted by a shader; k.add it to show it
//     await k.tween(shader, {name: value}, {duration})   move a shader's inputs to new values
//     await k.zoom(times, [x, y], {duration})   show one place that many times bigger; k.zoom(1) is the whole stage
//     await k.say(text, [text2])             the caption for this step, one per pack language; every say() is one step
//     k.values.name                          a value the build worked out (below): .text, written in its form; .latex;
//                                            and .number, to draw with
//     k.colors, k.scene, k.lang, k.langs, k.decorate(mobject)   (decorate: allowed to overlap what it marks)
//
// The math is worked out when the page is built, never as it plays. Beside its function, a lesson declares it as data:
//   export const checked = {
//     values: { mixed: ["7/5", "mixed"], layer: "4 * 3" },     // an expression in the math engine's language (reference/math-engine.md),
//                                                              // and the form to write it in if it has one
//     facts: [["7/10 < 4/5", "7/10 is less than 4/5"]],       // each must be true, with the words that say it
//   };
// The Rust engine works out each value and each fact as the page is built, and a fact that is not true stops the build.
// The build then plays the lesson through once with nothing drawn (dryRun, below) and reads every text k.tex, k.say and
// k.label are handed: an equation of numbers that does not hold, or LaTeX that will not typeset, stops it too. A
// mistake shown on purpose says so: k.tex(latex, { mistake: true }), or in words, in quotation marks as someone's: Sam
// wrote "3 × 6 = 15". As it plays, the lesson shows only the texts the build read. Arithmetic in stage units, easing
// and the camera is drawing, and stays in the lesson's code.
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

  /* ---------- shader pictures ---------- */

  // A shader input as WebGL takes it: a number, a "#RRGGBB" colour, or a list of 2 to 4 numbers.
  function shaderInput(name, value) {
    function number(v) { return typeof v === "number" && isFinite(v); }
    if (number(value)) { return value; }
    if (/^#[0-9a-f]{6}$/i.test(value)) { return [1, 3, 5].map(function (at) { return parseInt(value.slice(at, at + 2), 16) / 255; }); }
    if (Array.isArray(value) && value.length >= 2 && value.length <= 4 && value.every(number)) { return value.slice(); }
    throw new Error("The shader input " + name + " must be a number, a #RRGGBB colour or a list of 2 to 4 numbers.");
  }

  // A lesson writes one function, vec4 paint(vec2 p), with p in stage units from the plane's bottom left corner; the kit
  // writes the rest. The plane is opaque, because manim-web's default (transparent) shader plane hides every line on the
  // stage, even from behind. So a pixel is either drawn in full or, under half alpha, cut out.
  function shaderSource(code, inputs) {
    var declared = Object.keys(inputs).map(function (name) {
      return "uniform " + (Array.isArray(inputs[name]) ? "vec" + inputs[name].length : "float") + " " + name + ";";
    });
    return ["precision highp float;", "precision highp int;", "uniform float iTime;"].concat(declared, [
      "varying vec2 vUv;", code,
      "void main() {",
      "  vec4 painted = paint(vUv * kitSize);",
      "  if (painted.a < 0.5) discard;",
      "  gl_FragColor = vec4(painted.rgb, 1.0);",
      "}"]).join("\n");
  }

  // Compile a shader before it goes on the stage, and return the compiler's complaint, or null. A shader that fails
  // draws nothing and says so only in the console, so the lesson would play on with a hole where its picture should be.
  // The lines added here are the ones three.js adds that matter to a fragment shader.
  function compileError(source) {
    if (typeof document === "undefined") { return null; }
    if (compileError.gl === undefined) { compileError.gl = document.createElement("canvas").getContext("webgl2"); }
    var gl = compileError.gl;
    if (!gl) { return null; }
    var shader = gl.createShader(gl.FRAGMENT_SHADER);
    gl.shaderSource(shader, "#version 300 es\n#define varying in\nprecision highp float;\nout vec4 kitColor;\n#define gl_FragColor kitColor\n" + source);
    gl.compileShader(shader);
    var error = gl.getShaderParameter(shader, gl.COMPILE_STATUS) ? null : gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    return error;
  }

  function between(a, b, p) {
    return Array.isArray(a) ? a.map(function (v, i) { return v + (b[i] - v) * p; }) : a + (b - a) * p;
  }

  // The values the build worked out, as a lesson reads them: a name it did not declare stops it, saying so.
  function valuesOf(values) {
    var known = Object.freeze(Object.assign({}, values || {}));
    if (typeof Proxy !== "function") { return known; }
    return new Proxy(known, { get: function (all, name) {
      if (typeof name !== "string" || name in all || name === "then" || name === "toJSON") { return all[name]; }
      throw new Error("k.values has no " + name + ": declare it in checked.values, beside the lesson.");
    } });
  }

  // A stand-in for manim-web and for everything it makes, for a dry run. It takes any call, makes anything asked for,
  // and draws nothing. A method returns what it was called on, so calls chain as they do on a shape. It is not a
  // promise (it has no then), it counts as NaN, and taken apart or spread it gives sixteen more stand-ins.
  function standIn() {
    var kept = Object.create(null), parts = Object.create(null), proxy;
    function some() {
      var n = 0;
      return { next: function () { n += 1; return n > 16 ? { done: true, value: undefined } : { done: false, value: standIn() }; } };
    }
    proxy = new Proxy(function () {}, {
      get: function (target, key) {
        if (key === "then") { return undefined; }
        if (key === Symbol.toPrimitive) { return function () { return NaN; }; }
        if (key === Symbol.iterator) { return some; }
        if (typeof key !== "string") { return undefined; }
        if (key in kept) { return kept[key]; }
        return parts[key] || (parts[key] = standIn());
      },
      set: function (target, key, value) { kept[key] = value; return true; },
      apply: function (target, self) { return self && self.__kitStandIn === true ? self : standIn(); },
      construct: function () { return standIn(); }
    });
    kept.__kitStandIn = true;
    return proxy;
  }
  function standInScene() {
    var scene = { mobjects: [], camera: { frameWidth: 2 * FRAME.x, frame: standIn() }, threeScene: { children: [] } };
    scene.clear = function () { scene.mobjects = []; };
    scene.add = function () { Array.prototype.forEach.call(arguments, function (m) { if (scene.mobjects.indexOf(m) < 0) { scene.mobjects.push(m); } }); };
    scene.remove = function () { var gone = Array.prototype.slice.call(arguments); scene.mobjects = scene.mobjects.filter(function (m) { return gone.indexOf(m) < 0; }); };
    scene.play = function () { return Promise.resolve(); };
    scene.render = function () {};
    scene.wait = function () { return Promise.resolve(); };
    return scene;
  }

  // opts: { stage, caption, lesson, colors, values, read, lang, langs, order, onState(state) }
  // langs: the pack's one or two languages. lang: the one being shown, or "both". values: what the build worked out
  // from the lesson's checked values. read: every text the build read as it ran the lesson dry.
  function Player(opts) {
    this.opts = opts;
    this.langs = opts.langs || ["en"];
    this.lang = opts.lang || this.langs[0];
    this.values = valuesOf(opts.values);
    this.read = new Set(opts.read || []);
    this.dry = null;
    this.token = 0;
    this.step = 0;
    this.total = null;
    this.state = "loading";
    this.problems = [];
    this.paused = false;
    this.target = 0;
    this.fast = false;
    this.resume = null;
    this.error = null;
    this.shaders = [];
  }

  Player.prototype.emit = function () {
    if (this.opts.onState) {
      this.opts.onState({ state: this.state, step: this.step, total: this.total, problems: this.problems.slice(),
        error: this.error, paused: this.paused });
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

  // Solids need a light: without one manim-web draws them black. Clearing the stage takes its lights away as well.
  Player.prototype.light = function () {
    var three = this.scene.threeScene;
    if (three.children.some(function (child) { return child.isLight; })) { return; }
    var lights = new this.M.Lighting(three);
    lights.addAmbient({ intensity: 0.7 });
    lights.addDirectional({ intensity: 1.2, position: [4, 6, 8] });
  };

  // How wide the whole stage is to the camera, read before any lesson has moved it.
  Player.prototype.wholeStage = function () {
    if (!this.stageWidth) { this.stageWidth = this.scene.camera.frameWidth; }
    return this.stageWidth;
  };

  // Run the lesson from the start. With target > 0 it skips ahead instantly to that step and waits there.
  Player.prototype.run = function (target, paused) {
    var self = this, token = ++this.token;
    if (this.resume) { var r = this.resume; this.resume = null; r(); }
    this.scene.clear();
    this.light();
    // The camera keeps its place when the stage is cleared, so a lesson replayed from the start would open still zoomed
    // in on wherever it had got to.
    var camera = this.scene.camera;
    camera.frame.scale(this.wholeStage() / camera.frameWidth);
    camera.frame.moveTo([0, 0, 0]);
    // manim-web does not free a shader's GPU memory when it takes it off the stage.
    this.shaders.forEach(function (m) { m.dispose(); });
    this.shaders = [];
    this.step = 0;
    this.target = target;
    this.fast = target > 0;
    this.paused = paused;
    this.problems = [];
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
  // A text per pack language, given in the pack's order. Extra texts (a lesson written for two, in a one-language
  // pack) are left out. opts.order: the pack's languages, where the page shows one or two of more.
  Player.prototype.texts = function (given, what) {
    var self = this, order = this.opts.order || this.langs;
    if (given.length < order.length) {
      throw new Error(what + " needs a text in each of the pack's languages, in this order: " + order.join(", ") + ".");
    }
    var out = {};
    this.langs.forEach(function (l) { var text = given[order.indexOf(l)]; out[l] = text; self.shows(String(text), what); });
    return out;
  };
  // What a lesson is about to show. In a dry run it is kept, for the build to read: latex says the text is LaTeX whole,
  // as k.tex takes it, and not words with math in \( \), and mistake that it is a mistake shown on purpose. As the lesson
  // plays, it is shown only if the build read it. A text made as it plays, from where a shape landed, say, was never
  // read, and stops the lesson.
  Player.prototype.shows = function (text, what, latex, mistake) {
    if (this.dry) { this.dry.push({ what: what, text: text, latex: !!latex, mistake: !!mistake }); return; }
    if (!this.read.has(text)) {
      throw new Error(what + " was handed a text the page's build did not read: " + JSON.stringify(text) +
        ". A lesson shows what its code writes the same way each time it plays, with its math from checked.");
    }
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
    var self = this, M = this.M;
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
      M: M, scene: self.scene, colors: self.opts.colors, values: self.values,
      get lang() { return self.lang; },
      get langs() { return self.langs.slice(); },
      tex: function (latex, o) {
        o = o || {};
        self.shows(String(latex), "k.tex", true, o.mistake === true);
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
        var m = draw(1.2), ink = self.dry ? null : inkOf(m), taller = ink && roomBelow(ink);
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
      shader: function (o) {
        live();
        if (!(o.width > 0 && o.height > 0)) { throw new Error("A shader picture needs a width and a height in stage units."); }
        var inputs = {};
        Object.keys(o.inputs || {}).forEach(function (name) { inputs[name] = shaderInput(name, o.inputs[name]); });
        inputs.kitSize = [o.width, o.height];
        var source = shaderSource(o.code, inputs), error = self.dry ? null : compileError(source);
        if (error) { throw new Error("The shader did not compile: " + error); }
        var m = new M.ShaderMobject({ width: o.width, height: o.height, fragmentShader: source, uniforms: inputs, transparent: false });
        var at = o.at || [0, 0];
        m.moveTo([at[0], at[1], 0]);
        // Hold the picture under everything. manim-web numbers things in the order they are added, but sorts its shapes
        // by group first, so a shader added later would cover whatever happened to be put on the stage first.
        Object.defineProperty(m.getThreeObject(), "renderOrder", { get: function () { return -1; }, set: function () {} });
        m.__kitInputs = inputs;
        self.shaders.push(m);
        // Words and lines are meant to sit over the picture, so the layout check leaves it alone.
        return k.decorate(m);
      },
      tween: function (m, to, o) {
        live();
        var from = {}, end = {};
        Object.keys(to).forEach(function (name) {
          from[name] = m.__kitInputs[name];
          if (from[name] === undefined) { throw new Error("The shader has no input " + name + "."); }
          end[name] = shaderInput(name, to[name]);
          if ([].concat(end[name]).length !== [].concat(from[name]).length) { throw new Error("The shader input " + name + " cannot change to a different kind of value."); }
        });
        var moving = new M.UpdateFromAlphaFunc(m, function (_, p) {
          Object.keys(end).forEach(function (name) { m.setUniform(name, between(from[name], end[name], p)); });
        }, { duration: (o && o.duration) || 1 });
        return k.play(moving).then(function () {
          // Land exactly on the values asked for: 12.000001 cubes would start a thirteenth.
          Object.keys(end).forEach(function (name) { m.__kitInputs[name] = end[name]; m.setUniform(name, end[name]); });
        });
      },
      // Show one place `times` bigger. It is counted from the whole stage, so one zoom never builds on the last.
      zoom: function (times, at, o) {
        live();
        if (!(times >= 1)) { throw new Error("k.zoom takes how many times bigger to show the picture: 1 is the whole stage, and it cannot show more."); }
        var camera = self.scene.camera;
        at = at || [0, 0];
        var move = camera.frame.animate.scale(self.wholeStage() / times / camera.frameWidth).moveTo([at[0], at[1], 0]);
        return k.play(move.withDuration((o && o.duration) || 1.5));
      },
      say: function () {
        live();
        var texts = self.texts(Array.prototype.slice.call(arguments), "k.say");
        self.step += 1;
        self.setCaption(texts);
        if (!self.dry) { self.layoutCheck(); }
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

  // The lesson played through once with nothing drawn, as the page's build plays it: manim-web is a stand-in, so the
  // lesson runs from its first step to its last at once and hands over every text it would show. opts: { values, langs,
  // order, lang, colors }. Gives { shown: [{ what, text, latex, mistake }], steps, error }. What a lesson works out
  // from where a shape landed or how big it is comes out NaN here, so a text made from it cannot pass. With no colours
  // given (no page's theme), every colour the lesson asks for is grey.
  function dryRun(lesson, opts) {
    var grey = typeof Proxy === "function" ? new Proxy({}, { get: function (all, name) { return typeof name === "string" ? "#808080" : undefined; } }) : {};
    var player = new Player({ lesson: lesson, values: opts.values, langs: opts.langs, order: opts.order, lang: opts.lang,
      colors: opts.colors || grey, caption: {} });
    player.dry = [];
    player.M = standIn();
    player.scene = standInScene();
    return player.run(Infinity, false).then(function () {
      return { shown: player.dry, steps: player.step, error: player.state === "stopped" ? player.error : null };
    });
  }

  window.KitLesson = { Player: Player, dryRun: dryRun, loadManim: loadManim, MANIM_WEB: MANIM_WEB, roomBelow: roomBelow };
})();

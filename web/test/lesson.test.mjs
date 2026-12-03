// The lesson player's kit, run under Node with a stand-in for manim-web that records what it is asked to draw.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { createRequire } from "node:module";

function kitWithFakeManim(langs = ["en", "es"], lang = "en") {
  const context = { window: {}, console };
  vm.createContext(context);
  vm.runInContext(readFileSync(new URL("../lesson.js", import.meta.url), "utf8"), context);
  const made = [];
  class Text { constructor(options) { this.options = options; this.text = options.text; made.push(options); } }
  const player = Object.assign(Object.create(context.window.KitLesson.Player.prototype),
    { M: { Text }, opts: { core: {}, colors: { ink: "#000" } }, langs, lang, token: 1, scene: {} });
  return { kit: context.window.KitLesson.Player.prototype.kit.call(player, 1), made, player };
}

test("a label is drawn semibold, so the thin tails of g, j, p, q and y stay visible on a projected stage", async () => {
  // At Lexend's medium weight and a label's size, the tail of the y in Monday fades and the word reads as Mondav.
  const { kit, made } = kitWithFakeManim();
  await kit.label("Monday", "lunes", { size: 26 });
  assert.equal(made[0].fontWeight, "600");
});

function lessonModule() {
  const context = { window: {}, console };
  vm.createContext(context);
  vm.runInContext(readFileSync(new URL("../lesson.js", import.meta.url), "utf8"), context);
  return context.window.KitLesson;
}

test("a word whose ink reaches past the bottom of its image needs a taller image", () => {
  // manim-web sizes a word's image as (lineHeight + 0.4) x the drawing size and draws from 0.2 x that size down.
  // Some browsers set the letters lower than others, so the bottoms of g, j, p, q and y can fall outside it.
  const { roomBelow } = lessonModule();
  // An image 128 tall at line height 1.2 has a drawing size of 80. Ink to 126 leaves 2 of the 6.4 needed.
  const taller = roomBelow({ height: 128, lineHeight: 1.2, inkBottom: 126 });
  assert.ok(taller > 1.2, `asked for ${taller}`);
  // With the taller line height the image holds the ink with room to spare.
  const size = 128 / 1.6;
  assert.ok((taller + 0.4) * size >= 126 + 0.08 * size);
});

test("a word that already fits keeps its line height", () => {
  const { roomBelow } = lessonModule();
  assert.equal(roomBelow({ height: 128, lineHeight: 1.2, inkBottom: 110 }), null);
});


test("a label in a one-language pack takes one text", async () => {
  const { kit, made } = kitWithFakeManim(["ht"], "ht");
  await kit.label("Lendi", { size: 26 });
  assert.equal(made[0].text, "Lendi");
  assert.equal(made[0].fontSize, 26);
});

test("a label side by side shows the pack's two languages in order", async () => {
  const { kit, made } = kitWithFakeManim(["en", "vi"], "both");
  await kit.label("Monday", "Thứ Hai");
  assert.equal(made[0].text, "Monday / Thứ Hai");
});

test("a caption is needed in each of the pack's languages", async () => {
  const { kit } = kitWithFakeManim(["en", "ht"], "en");
  await assert.rejects(async () => kit.say("Only English"), /en, ht/);
});

/* ---------- shader pictures ---------- */

const Core = createRequire(import.meta.url)("../core.js");

// The kit with a stand-in for manim-web's ShaderMobject. A played animation is stepped at the start, middle and end,
// and the shader's inputs are noted each time. `compiler` stands in for the browser's shader compiler.
function kitForShaders({ fast = false, steps = [0, 0.5, 1], compiler } = {}) {
  const context = { window: {}, console };
  if (compiler !== undefined) {
    const gl = { FRAGMENT_SHADER: 1, COMPILE_STATUS: 2, createShader: () => ({}), shaderSource: (s, text) => { gl.source = text; },
      compileShader: () => {}, getShaderParameter: () => compiler === null, getShaderInfoLog: () => compiler, deleteShader: () => {} };
    context.document = { createElement: () => ({ getContext: () => gl }) };
  }
  vm.createContext(context);
  vm.runInContext(readFileSync(new URL("../lesson.js", import.meta.url), "utf8"), context);
  const KitLesson = context.window.KitLesson;
  const seen = [], durations = [], made = [];
  class ShaderMobject {
    constructor(options) { this.options = options; this.inputs = { ...options.uniforms }; made.push(this); }
    moveTo(point) { this.at = Array.from(point); return this; }
    setUniform(name, value) { this.inputs[name] = value; return this; }
    getThreeObject() { return (this.drawn = this.drawn || { renderOrder: 0 }); }
    dispose() { this.disposed = true; }
  }
  class UpdateFromAlphaFunc {
    constructor(mobject, update, options) { Object.assign(this, { mobject, update, duration: options.duration }); }
  }
  const scene = {
    clear() {},
    async play(...animations) {
      for (const animation of animations) {
        durations.push(animation.duration);
        for (const alpha of steps) { animation.update(animation.mobject, alpha); seen.push(plain(animation.mobject.inputs)); }
      }
    },
  };
  const player = Object.assign(new KitLesson.Player({ core: Core, colors: {}, caption: {}, lesson: async () => {} }),
    { M: { ShaderMobject, UpdateFromAlphaFunc }, token: 1, scene, fast });
  return { kit: player.kit(1), player, seen, durations, made };
}
function plain(value) { return JSON.parse(JSON.stringify(value)); }
const CODE = "vec4 paint(vec2 p) { return vec4(1.0); }";

test("a shader picture is an opaque plane, placed where asked, that the layout check leaves alone", () => {
  // manim-web's default (transparent) shader plane hides every line on the stage, so the kit's must be opaque.
  const { kit } = kitForShaders();
  const picture = kit.shader({ width: 6, height: 4, at: [-3, 0.5], code: CODE });
  assert.equal(picture.options.transparent, false);
  assert.equal(picture.options.width, 6);
  assert.equal(picture.options.height, 4);
  assert.deepEqual(picture.at, [-3, 0.5, 0]);
  assert.equal(picture.__kitDecoration, true);
});

test("a shader picture stays under every shape on the stage, whatever order they were added in", () => {
  // manim-web numbers things as they are added, and without this a shader covers whatever was put on the stage first.
  const { kit } = kitForShaders();
  const picture = kit.shader({ width: 6, height: 4, code: CODE });
  picture.getThreeObject().renderOrder = 5;   // what manim-web does as it adds it to the stage
  assert.equal(picture.getThreeObject().renderOrder, -1);
});

test("a shader's inputs take numbers, checked fractions, colours and points, each declared with its type", () => {
  const { kit } = kitForShaders();
  const picture = kit.shader({ width: 6, height: 4, code: CODE,
    inputs: { uLevel: Core.F(3, 4), uCount: 2, uColor: "#FF8000", uCorner: [1, 2] } });
  assert.deepEqual(plain(picture.inputs), { uLevel: 0.75, uCount: 2, uColor: [1, 128 / 255, 0], uCorner: [1, 2], kitSize: [6, 4] });
  const source = picture.options.fragmentShader;
  for (const line of ["uniform float uLevel;", "uniform float uCount;", "uniform vec3 uColor;", "uniform vec2 uCorner;", "uniform vec2 kitSize;"]) {
    assert.ok(source.includes(line), line);
  }
});

test("shader code paints in stage units, and what it leaves clear is cut out rather than blended", () => {
  const { kit } = kitForShaders();
  const source = kit.shader({ width: 6, height: 4, code: CODE }).options.fragmentShader;
  assert.ok(source.includes(CODE));
  assert.ok(source.includes("paint(vUv * kitSize)"));
  assert.ok(source.includes("discard"));
});

test("a shader input that is not a number, a colour or a point is refused by name", () => {
  const { kit } = kitForShaders();
  assert.throws(() => kit.shader({ width: 1, height: 1, code: CODE, inputs: { uColor: "blue" } }), /uColor/);
  assert.throws(() => kit.shader({ width: 1, height: 1, code: CODE, inputs: { uLevel: NaN } }), /uLevel/);
});

test("a shader picture with no size is refused, since it would draw nothing and not say why", () => {
  const { kit, made } = kitForShaders();
  assert.throws(() => kit.shader({ width: 6, code: CODE }), /width and a height/);
  assert.equal(made.length, 0);
});

test("tween moves a shader's inputs from where they are to the new values and ends exactly there", async () => {
  const { kit, seen, durations } = kitForShaders();
  const picture = kit.shader({ width: 1, height: 1, code: CODE, inputs: { uCount: 0, uColor: "#000000" } });
  await kit.tween(picture, { uCount: Core.F(12), uColor: "#FFFFFF" }, { duration: 2 });
  assert.deepEqual(durations, [2]);
  assert.deepEqual(seen.map((inputs) => inputs.uCount), [0, 6, 12]);
  assert.deepEqual(seen[1].uColor, [0.5, 0.5, 0.5]);
  await kit.tween(picture, { uCount: 14 });
  assert.equal(seen[3].uCount, 12, "the next tween starts where the last one ended");
  assert.equal(picture.inputs.uCount, 14);
});

test("skipping back to a step leaves a shader at the value that step set, even if no frame was drawn", async () => {
  const { kit, durations } = kitForShaders({ fast: true, steps: [] });
  const picture = kit.shader({ width: 1, height: 1, code: CODE, inputs: { uCount: 0 } });
  await kit.tween(picture, { uCount: 9 }, { duration: 3 });
  assert.deepEqual(durations, [0.001]);
  assert.equal(picture.inputs.uCount, 9);
});

test("tween refuses an input the shader does not have, or a value of another kind", () => {
  const { kit } = kitForShaders();
  const picture = kit.shader({ width: 1, height: 1, code: CODE, inputs: { uCount: 0 } });
  assert.throws(() => kit.tween(picture, { uCuont: 3 }), /uCuont/);
  assert.throws(() => kit.tween(picture, { uCount: "#FFFFFF" }), /uCount/);
});

test("shader code that does not compile stops the lesson with the compiler's words", () => {
  // Otherwise it draws nothing, says so only in the console, and the lesson plays on with a hole in it.
  const { kit, made } = kitForShaders({ compiler: "ERROR: 0:12: 'colr' : undeclared identifier" });
  assert.throws(() => kit.shader({ width: 1, height: 1, code: CODE }), /undeclared identifier/);
  assert.equal(made.length, 0);
});

test("shader code that compiles goes on to be drawn", () => {
  const { kit, made } = kitForShaders({ compiler: null });
  kit.shader({ width: 1, height: 1, code: CODE });
  assert.equal(made.length, 1);
});

test("running a lesson again frees the shaders of the run before", async () => {
  // Back and Restart replay the lesson from the start, so every press would otherwise keep another set on the GPU.
  const { kit, player } = kitForShaders();
  const picture = kit.shader({ width: 1, height: 1, code: CODE });
  await player.run(0, false);
  assert.equal(picture.disposed, true);
});

// The lesson player's kit, run under Node with a stand-in for manim-web that records what it is asked to draw.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

function kitWithFakeManim(langs = ["en", "es"], lang = "en") {
  const context = { window: {}, console };
  vm.createContext(context);
  vm.runInContext(readFileSync(new URL("../lesson.js", import.meta.url), "utf8"), context);
  const made = [];
  class Text { constructor(options) { this.options = options; this.text = options.text; made.push(options); } }
  // A page whose build read every text these tests hand over.
  const player = Object.assign(Object.create(context.window.KitLesson.Player.prototype),
    { M: { Text }, opts: { colors: { ink: "#000" } }, langs, lang, token: 1, scene: {}, read: { has: () => true } });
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

/* ---------- the math, worked out when the page is built ---------- */

test("the kit works no math out: it has no F, no value and no confirm, only the values the build worked out", () => {
  const values = { mixed: { text: "1 2/5", latex: "1\\frac{2}{5}", number: 1.4 } };
  const player = new (lessonModule().Player)({ colors: {}, caption: {}, lesson: async () => {}, values, read: [] });
  const kit = Object.assign(player, { M: {}, token: 1, scene: {} }).kit(1);
  for (const name of ["F", "value", "confirm"]) assert.equal(kit[name], undefined, name);
  assert.equal(kit.values.mixed.text, "1 2/5");
  assert.equal(kit.values.mixed.number, 1.4);
  assert.throws(() => kit.values.mixd, /k.values has no mixd: declare it in checked.values/);
});

test("as it plays, a lesson shows only the texts its build read", async () => {
  const Lesson = lessonModule();
  const player = new Lesson.Player({ colors: {}, caption: {}, lesson: async () => {}, langs: ["en"], read: ["4 \\times 3 = 12", "One layer."] });
  const k = Object.assign(player, { M: { MathTex: class {}, Text: class {} }, token: 1, scene: { mobjects: [] } }).kit(1);
  await k.tex("4 \\times 3 = 12");
  await assert.rejects(async () => k.tex("4 \\times 3 = 13"), /k.tex was handed a text the page's build did not read: "4 \\\\times 3 = 13"/);
  await assert.rejects(async () => k.label("Two layers."), /k.label was handed a text the page's build did not read/);
});

test("a dry run plays a lesson to its end with nothing drawn and hands over every text it would show", async () => {
  const Lesson = lessonModule();
  async function lesson(k, M) {
    const row = new M.VGroup();
    for (let i = 0; i < 3; i++) row.add(new M.Square({ sideLength: 1 }).setFill(k.colors.accent, 1));
    row.arrange(M.RIGHT, 0).moveTo([0, 1, 0]);
    const [first] = row.submobjects;
    await k.play(new M.Create(row), new M.Indicate(first));
    const sum = (await k.tex("1 + 2 = " + k.values.three.text, { size: 1.5 })).nextTo(row, M.DOWN, 0.4);
    await k.show(sum);
    await k.tex("1 + 1 = 3", { mistake: true });
    await k.zoom(2, [0, 1]);
    await k.say("Three squares.", "Tres cuadrados.");
    await k.label("three", "tres");
    await k.say("Done.", "Listo.");
  }
  const run = await Lesson.dryRun(lesson, { values: { three: { text: "3", latex: "3", number: 3 } }, langs: ["en", "es"], lang: "both" });
  assert.equal(run.error, null);
  assert.equal(run.steps, 2);
  assert.deepEqual(JSON.parse(JSON.stringify(run.shown)), [
    { what: "k.tex", text: "1 + 2 = 3", latex: true, mistake: false },
    { what: "k.tex", text: "1 + 1 = 3", latex: true, mistake: true },
    { what: "k.say", text: "Three squares.", latex: false, mistake: false },
    { what: "k.say", text: "Tres cuadrados.", latex: false, mistake: false },
    { what: "k.label", text: "three", latex: false, mistake: false },
    { what: "k.label", text: "tres", latex: false, mistake: false },
    { what: "k.say", text: "Done.", latex: false, mistake: false },
    { what: "k.say", text: "Listo.", latex: false, mistake: false },
  ]);
});

test("a dry run cannot know where a shape landed, so a text made from it comes out NaN, and a lesson that fails says why", async () => {
  const Lesson = lessonModule();
  const measured = await Lesson.dryRun(async (k, M) => {
    const box = new M.Square({ sideLength: 2 });
    await k.say("It is " + box.width + " wide.");
  }, { langs: ["en"] });
  assert.equal(measured.shown[0].text, "It is NaN wide.");
  const failed = await Lesson.dryRun(async (k) => { await k.say("One."); k.values.missing.text; }, { langs: ["en"] });
  assert.match(failed.error, /k.values has no missing/);
  assert.equal(failed.steps, 1);
});

/* ---------- shader pictures ---------- */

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
  const { camera, threeScene, Lighting, clear } = viewAndLights();
  const scene = {
    camera, threeScene, clear,
    async play(...animations) {
      for (const animation of animations) {
        durations.push(animation.duration);
        for (const alpha of steps) { animation.update(animation.mobject, alpha); seen.push(plain(animation.mobject.inputs)); }
      }
    },
  };
  const player = Object.assign(new KitLesson.Player({ colors: {}, caption: {}, lesson: async () => {} }),
    { M: { ShaderMobject, UpdateFromAlphaFunc, Lighting }, token: 1, scene, fast });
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

test("a shader's inputs take numbers, colours and points, each declared with its type", () => {
  const { kit } = kitForShaders();
  const picture = kit.shader({ width: 6, height: 4, code: CODE,
    inputs: { uLevel: 0.75, uCount: 2, uColor: "#FF8000", uCorner: [1, 2] } });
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
  await kit.tween(picture, { uCount: 12, uColor: "#FFFFFF" }, { duration: 2 });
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

/* ---------- the view, and lights for solids ---------- */

// A stand-in for manim-web's camera and lights. The camera's frame is a mobject there: scaling it changes how much of
// the stage is seen and moving it changes which part. Clearing the stage takes its lights away with everything else.
function viewAndLights() {
  const camera = { frameWidth: 16, at: [0, 0, 0] };
  class Move {
    constructor() { this.steps = []; this.duration = 1; }
    scale(by) { this.steps.push(() => { camera.frameWidth *= by; }); return this; }
    moveTo(point) { this.steps.push(() => { camera.at = Array.from(point); }); return this; }
    withDuration(seconds) { this.duration = seconds; return this; }
  }
  camera.frame = {
    get animate() { return new Move(); },
    scale(by) { camera.frameWidth *= by; return this; },
    moveTo(point) { camera.at = Array.from(point); return this; },
  };
  const threeScene = { children: [] };
  class Lighting {
    constructor(three) { this.three = three; }
    addAmbient(options) { this.three.children.push({ isLight: true, kind: "ambient", ...options }); }
    addDirectional(options) { this.three.children.push({ isLight: true, kind: "directional", ...options }); }
  }
  return { camera, threeScene, Lighting, clear() { threeScene.children.length = 0; } };
}

// The kit on that stage. A played move lands where it was sent, and its length is noted.
function kitWithCamera({ fast = false, lesson = async () => {} } = {}) {
  const { camera, threeScene, Lighting, clear } = viewAndLights();
  const durations = [];
  const scene = {
    camera, threeScene, clear,
    async play(...moves) { moves.forEach((move) => { durations.push(move.duration); move.steps.forEach((step) => step()); }); },
  };
  const player = Object.assign(new (lessonModule().Player)({ colors: {}, caption: {}, lesson }),
    { M: { Lighting }, token: 1, scene, fast });
  return { kit: player.kit(1), player, camera, scene, durations };
}

test("zoom shows one place so many times bigger", async () => {
  const { kit, camera } = kitWithCamera();
  await kit.zoom(2, [3, -1]);
  assert.equal(camera.frameWidth, 8);
  assert.deepEqual(camera.at, [3, -1, 0]);
});

test("each zoom is counted from the whole stage, so zooms do not build on each other", async () => {
  // Scaling the camera twice would multiply: 2 times bigger, then 4 times, would leave the picture 8 times bigger.
  const { kit, camera } = kitWithCamera();
  await kit.zoom(2, [1, 0]);
  await kit.zoom(4, [5, 0]);
  assert.equal(camera.frameWidth, 4);
  assert.deepEqual(camera.at, [5, 0, 0]);
});

test("zoom of 1 shows the whole stage again", async () => {
  const { kit, camera } = kitWithCamera();
  await kit.zoom(4, [3, -1]);
  await kit.zoom(1);
  assert.equal(camera.frameWidth, 16);
  assert.deepEqual(camera.at, [0, 0, 0]);
});

test("zoom refuses to show more than the whole stage", () => {
  const { kit } = kitWithCamera();
  assert.throws(() => kit.zoom(0.5), /whole stage/);
});

test("a zoom takes a second and a half unless the lesson says how long", async () => {
  const { kit, durations } = kitWithCamera();
  await kit.zoom(2, [1, 0]);
  await kit.zoom(1, [0, 0], { duration: 3 });
  assert.deepEqual(durations, [1.5, 3]);
});

test("a zoom on the way back to an earlier step takes no time", async () => {
  const { kit, durations } = kitWithCamera({ fast: true });
  await kit.zoom(2, [1, 0]);
  assert.deepEqual(durations, [0.001]);
});

test("running a lesson again starts from the whole stage, however far in it had zoomed", async () => {
  // manim-web's camera keeps its place when the stage is cleared. Back replays the lesson from the start, so without
  // this its first steps would be shown through the zoom of a later one, and a second zoom would build on the first.
  const { player, camera } = kitWithCamera({ lesson: async (k) => { await k.zoom(2, [3, -1]); } });
  await player.run(0, false);
  assert.equal(camera.frameWidth, 8);
  let seenAtStart = null;
  player.opts.lesson = async (k) => { seenAtStart = [camera.frameWidth, ...camera.at]; await k.zoom(2, [3, -1]); };
  await player.run(0, false);
  assert.deepEqual(seenAtStart, [16, 0, 0, 0]);
  assert.equal(camera.frameWidth, 8);
});

test("every run lights the stage, so a solid is not drawn black", async () => {
  // manim-web draws a solid black until the stage has a light, and takes the lights away each time the stage is cleared.
  const { player, scene } = kitWithCamera();
  await player.run(0, false);
  await player.run(0, false);
  assert.deepEqual(scene.threeScene.children.map((light) => light.kind).sort(), ["ambient", "directional"]);
});

test("a stage that kept its lights is not lit twice", async () => {
  const { player, scene } = kitWithCamera();
  scene.clear = () => {};
  await player.run(0, false);
  await player.run(0, false);
  assert.equal(scene.threeScene.children.length, 2);
});

test("a lesson gives a text in each of the pack's languages, and a page in one or two of more says the ones it shows", () => {
  const { player } = kitWithFakeManim(["en", "ht"], "en");
  player.opts.order = ["en", "es", "ht"];
  assert.deepEqual(JSON.parse(JSON.stringify(player.texts(["Three.", "Tres.", "Twa."], "say"))), { en: "Three.", ht: "Twa." });
  assert.throws(() => player.texts(["Three.", "Tres."], "say"), /say needs a text in each of the pack's languages, in this order: en, es, ht\./);
  // A page in all of the pack's languages has no order of its own: its languages are the pack's.
  const { player: both } = kitWithFakeManim(["en", "es"], "en");
  assert.deepEqual(JSON.parse(JSON.stringify(both.texts(["Three.", "Tres."], "say"))), { en: "Three.", es: "Tres." });
});

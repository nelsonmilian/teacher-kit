// The story stage's pure parts: the camera, the steps, and the layout check.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const Stage = createRequire(import.meta.url)("../stage.js");

test("the camera holds before its first key and after its last", () => {
  const keys = [[0, 100, 200, 1], [2, 300, 200, 2]];
  assert.deepEqual(Stage.cameraAt(keys, -1), { x: 100, y: 200, z: 1 });
  assert.deepEqual(Stage.cameraAt(keys, 5), { x: 300, y: 200, z: 2 });
});

test("the camera zooms evenly: halfway through a zoom from 1 to 4 it is at 2, not 2.5", () => {
  // Each frame enlarges by the same factor, so a zoom feels steady instead of slow and then sudden.
  const cam = Stage.cameraAt([[0, 0, 0, 1], [1, 0, 0, 4, "linear"]], 0.5);
  assert.ok(Math.abs(cam.z - 2) < 1e-9, `z was ${cam.z}`);
});

test("a camera key can name its ease", () => {
  const smooth = Stage.cameraAt([[0, 0, 0, 1], [1, 100, 0, 1, "sineInOut"]], 0.25).x;
  const linear = Stage.cameraAt([[0, 0, 0, 1], [1, 100, 0, 1, "linear"]], 0.25).x;
  assert.ok(smooth < linear);
});

test("each moment belongs to one step", () => {
  const starts = Stage.starts([{ dur: 5 }, { dur: 3 }, { dur: 4 }]);
  assert.deepEqual(starts, [0, 5, 8]);
  assert.equal(Stage.beatAt(starts, 0), 0);
  assert.equal(Stage.beatAt(starts, 5), 1);
  assert.equal(Stage.beatAt(starts, 11.9), 2);
});

test("the layout check finds words on top of words, and words cut by the edge of the stage", () => {
  const boxes = [
    { what: "Monday", x0: 100, y0: 100, x1: 200, y1: 130 },
    { what: "1/2", x0: 190, y0: 95, x1: 230, y1: 140 },
    { what: "Tuesday", x0: 1250, y0: 300, x1: 1350, y1: 330 },
    { what: "far away", x0: 2000, y0: 300, x1: 2100, y1: 330 },
  ];
  const found = Stage.layoutProblems(boxes, { w: 1280, h: 720 });
  assert.deepEqual(found.map((p) => p.kind).sort(), ["cut by the edge", "overlap"]);
  assert.deepEqual(found.find((p) => p.kind === "overlap").what, ["Monday", "1/2"]);
  assert.deepEqual(found.find((p) => p.kind === "cut by the edge").what, ["Tuesday"]);
});

test("words that only touch are not an overlap", () => {
  const boxes = [{ what: "a", x0: 0, y0: 0, x1: 100, y1: 30 }, { what: "b", x0: 98, y0: 0, x1: 200, y1: 30 }];
  assert.deepEqual(Stage.layoutProblems(boxes, { w: 1280, h: 720 }), []);
});

test("only words at rest are judged: a word still moving 0.3 seconds later is passing through", () => {
  const now = [{ what: "Monday", x0: 10, y0: 10, x1: 90, y1: 40 }, { what: "1/2", x0: 1250, y0: 10, x1: 1300, y1: 40 }];
  const later = [{ what: "Monday", x0: 10.4, y0: 10, x1: 90.4, y1: 40 }, { what: "1/2", x0: 1200, y0: 10, x1: 1250, y1: 40 }];
  assert.deepEqual(Stage.resting(now, later).map((b) => b.what), ["Monday"]);
});

test("shapes become outlines a look can redraw: a rounded rectangle and a circle", () => {
  const box = Stage.outline.rrect(0, 0, 100, 40, 10);
  const xs = box.map((p) => p[0]), ys = box.map((p) => p[1]);
  assert.deepEqual([Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)].map(Math.round), [0, 100, 0, 40]);
  const ring = Stage.outline.circle(50, 50, 20);
  assert.ok(ring.length >= 16 && ring.every(([x, y]) => Math.abs(Math.hypot(x - 50, y - 50) - 20) < 1e-9));
});

test("a cut-paper edge wobbles, but the same shape always gets the same edge, so nothing flickers", () => {
  const square = [[0, 0], [100, 0], [100, 100], [0, 100]];
  const a = Stage.cutEdge(square, 7), b = Stage.cutEdge(square, 7), c = Stage.cutEdge(square, 8);
  assert.deepEqual(a, b);
  assert.notDeepEqual(a, c);
  assert.ok(a.length > square.length);
  assert.ok(a.every(([x, y]) => x > -3 && x < 103 && y > -3 && y < 103));
});

test("a story can name its look, and an unknown look falls back to flat", () => {
  assert.equal(Stage.lookOf("sketch"), "sketch");
  assert.equal(Stage.lookOf("paper"), "paper");
  assert.equal(Stage.lookOf("watercolour-ish"), "flat");
  assert.deepEqual(Stage.LOOKS, ["flat", "sketch", "paper", "chalk"]);
});

test("a walker's planted foot slides back at exactly the walking speed, so it stays put on the ground", () => {
  const walk = Stage.gait("walk"), dt = 0.01;
  const a = walk.pose(0.1), b = walk.pose(0.1 + dt / walk.period);
  const planted = [0, 1].find((i) => a.feet[i].stance && b.feet[i].stance);
  const slide = (a.feet[planted].ankle[0] - b.feet[planted].ankle[0]) / dt;
  assert.ok(Math.abs(slide - walk.speed) < walk.speed * 0.15, `foot slid at ${slide}, body moves at ${walk.speed}`);
});

test("a walker that stops stands on both feet", () => {
  const still = Stage.gait("walk").pose(0.37, 0);
  assert.ok(still.feet.every((f) => f.stance && Math.abs(f.ankle[1] - 118.4) < 1e-9));
});

test("a chalk scumble fills its shape with runs, the same every time, and can be drawn part-way", () => {
  const square = [[0, 0], [100, 0], [100, 100], [0, 100]];
  const runs = Stage.scumbleRuns(square, 0.5, 8, 3);
  assert.ok(runs.length > 8);
  assert.deepEqual(runs, Stage.scumbleRuns(square, 0.5, 8, 3));
  assert.ok(runs.every((run) => run.every(([x, y]) => x >= -1 && x <= 101 && y >= -1 && y <= 101)));
  assert.equal(Stage.runsDrawn(runs.length, 0.5), Math.floor(runs.length / 2));
});

test("the layout check finds words and math too small to read where they land on the stage", () => {
  const boxes = [
    { what: "a label", kind: "words", x0: 10, y0: 10, x1: 120, y1: 26 },             // 16 tall on screen
    { what: "a big label", kind: "words", x0: 10, y0: 100, x1: 160, y1: 130 },
    { what: "23 × 4", kind: "math", x0: 300, y0: 10, x1: 420, y1: 46 },              // a fraction-height box 36 tall: digits about 16
    { what: "92", kind: "math-tight", x0: 300, y0: 100, x1: 360, y1: 140 },          // digits that fill a box 40 tall
  ];
  const small = Stage.layoutProblems(boxes, { w: 1280, h: 720 }).filter((p) => p.kind === "too small").map((p) => p.what[0]);
  assert.deepEqual(small.sort(), ["23 × 4", "a label"]);
});

test("S.image draws preloaded story images with contain/cover/fill fit and is a safe no-op when unloaded", () => {
  const S = Stage.makeKit();
  const calls = [];
  const fakeG = {
    globalAlpha: 1,
    save() {},
    restore() {},
    translate() {},
    rotate() {},
    scale() {},
    drawImage(...args) { calls.push(args); },
  };
  assert.equal(S.image(fakeG, "missing", 0, 0, 100, 100), false);
  S.images.fish = { img: { naturalWidth: 200, naturalHeight: 100 }, w: 200, h: 100 };
  assert.equal(S.image(fakeG, "fish", 10, 20, 100, 100, { fit: "contain" }), true);
  // 200x100 contained inside 100x100 -> 100x50 centered vertically at y = 20 + 25 = 45
  assert.deepEqual(calls[0].slice(5), [10, 45, 100, 50]);
  assert.equal(S.image(fakeG, "fish", 50, 50, 100, 100, { anchor: "center", fit: "fill" }), true);
  assert.deepEqual(calls[1].slice(5), [0, 0, 100, 100]);
});

test("story captions split inline LaTeX \\(...\\) segments and render them as inline MathJax SVG spans", async () => {
  assert.deepEqual(Stage.captionSegments("Tank is \\(1\\frac{1}{2}\\text{ ft}\\) tall."), [
    { text: "Tank is " },
    { tex: "1\\frac{1}{2}\\text{ ft}" },
    { text: " tall." },
  ]);
  const plain = await Stage.typesetCaption(() => { throw new Error("should not call render"); }, "Plain <text> & more");
  assert.equal(plain, "Plain &lt;text&gt; &amp; more");

  const rendered = await Stage.typesetCaption(async (latex, opts) => {
    assert.equal(opts.color, "currentColor");
    assert.match(latex, /\\displaystyle/);
    return { svgElement: { outerHTML: `<svg data-tex="${latex}"></svg>` }, width: 3, height: 2 };
  }, "Volume: \\(\\frac{72}{8} = 9\\) cu ft");
  assert.match(rendered, /^Volume: <span class="kit-cap-tex"><svg /);
  assert.match(rendered, /<\/svg><\/span> cu ft$/);
});

test("a story that cannot start is refused, not thrown at the page, which goes on and says why", async () => {
  // app.js starts the story and catches a refusal; a throw would stop the rest of the page from starting.
  const stories = {
    "could not be read": () => { throw new Error("no story here"); },
    "must return beats": () => ({}),
    "a length and a caption": () => ({ beats: [{ dur: 0, en: "Hi." }], camera: [], math: {}, draw() {} }),
    "did not read": () => ({ beats: [{ dur: 1, en: "Hi." }], camera: [], math: {}, draw() {} }),
  };
  for (const [said, lesson] of Object.entries(stories)) {
    const states = [];
    const player = new Stage.Player({ lesson, read: [], langs: ["en"], onState: (s) => states.push(s) });
    let started;
    assert.doesNotThrow(() => { started = player.start(); }, said);
    await assert.rejects(started, (error) => error.message.includes(said), said);
    assert.equal(states.at(-1).state, "stopped", said);
    assert.ok(states.at(-1).error.includes(said), said);
  }
});

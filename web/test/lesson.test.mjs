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

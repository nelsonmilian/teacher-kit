// The lesson player's kit, run under Node with a stand-in for manim-web that records what it is asked to draw.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

function kitWithFakeManim() {
  const context = { window: {}, console };
  vm.createContext(context);
  vm.runInContext(readFileSync(new URL("../lesson.js", import.meta.url), "utf8"), context);
  const made = [];
  class Text { constructor(options) { this.options = options; this.text = options.text; made.push(options); } }
  const player = { M: { Text }, opts: { core: {}, colors: { ink: "#000" } }, lang: "en", token: 1, scene: {} };
  return { kit: context.window.KitLesson.Player.prototype.kit.call(player, 1), made };
}

test("a label is drawn semibold, so the thin tails of g, j, p, q and y stay visible on a projected stage", async () => {
  // At Lexend's medium weight and a label's size, the tail of the y in Monday fades and the word reads as Mondav.
  const { kit, made } = kitWithFakeManim();
  await kit.label("Monday", "lunes", { size: 26 });
  assert.equal(made[0].fontWeight, "600");
});

// A theme sets how the pages look and what the levels are called. The problems carry the theme's world.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const T = require("../themes.js");
const { LEVELS } = require("../core.js");

test("a pack with no theme gets the classic look", () => assert.equal(T.resolve(undefined).name, "classic"));
test("every theme names all three levels in both languages", () => {
  for (const theme of Object.values(T.THEMES)) for (const level of LEVELS) {
    assert.ok(theme.levels[level].en && theme.levels[level].es, theme.name + " " + level);
  }
});
test("football calls its hardest level overtime", () =>
  assert.deepEqual(T.resolve("football").levels.challenge, { en: "Overtime", es: "Tiempo extra" }));
test("there is a soccer theme because futbol means soccer in Spanish", () => assert.equal(T.resolve("soccer").label.es, "Fútbol"));
test("theme names ignore capitals", () => assert.equal(T.resolve("Football").name, "football"));
test("an unknown theme is refused and the choices are listed", () => assert.throws(() => T.resolve("dinosaurs"), /football/));
test("a built-in theme can take its own colours", () => {
  const theme = T.resolve({ base: "football", accent: "#AA3300" });
  assert.equal(theme.name, "football");
  assert.equal(theme.palette.accent, "#AA3300");
});
test("a colour that is not a hex code is refused", () =>
  assert.throws(() => T.resolve({ base: "classic", accent: "red; background: url(x)" }), /accent/));
test("level names can be changed one at a time", () => {
  const theme = T.resolve({ base: "classic", levels: { challenge: { en: "Boss level", es: "Nivel jefe" } } });
  assert.equal(theme.levels.challenge.en, "Boss level");
  assert.equal(theme.levels.practice.en, "Practice");
});
test("a setting the kit does not know is refused", () => assert.throws(() => T.resolve({ base: "classic", font: "Comic Sans" }), /font/));
test("changing one pack's theme does not change the built-in theme", () => {
  T.resolve({ base: "classic", accent: "#123456" });
  assert.notEqual(T.THEMES.classic.palette.accent, "#123456");
});
test("each theme brings its own picture and strip", () => {
  for (const name of Object.keys(T.THEMES)) {
    const theme = T.resolve(name);
    assert.ok(theme.emblem.startsWith("<svg") && theme.strip.includes('class="strip'), name);
  }
});
test("the football strip is marked like a field", () => {
  const strip = T.resolve("football").strip;
  for (const yards of [10, 20, 30, 40, 50]) assert.ok(strip.includes(">" + yards + "<"));
});
test("the theme becomes CSS custom properties", () => {
  const css = T.cssVariables(T.resolve("football"));
  assert.match(css, /--accent: #2F6B33/);
  assert.match(css, /--display: "Graduate"/);
});
test("the lesson gets colours that read on its dark stage", () => {
  const colors = T.lessonColors(T.resolve("soccer"));
  for (const key of ["ink", "accent", "accent2", "muted", "good", "bad", "background"]) assert.match(colors[key], /^#[0-9A-F]{6}$/i);
});

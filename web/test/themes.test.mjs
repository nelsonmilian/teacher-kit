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
test("a setting the kit does not know is refused", () => assert.throws(() => T.resolve({ base: "classic", sparkle: "yes" }), /sparkle/));
test("changing one pack's theme does not change the built-in theme", () => {
  T.resolve({ base: "classic", accent: "#123456" });
  assert.notEqual(T.THEMES.classic.palette.accent, "#123456");
});
test("each theme brings its own picture and strip", () => {
  for (const name of Object.keys(T.THEMES)) {
    const theme = T.resolve(name);
    assert.ok(theme.emblem.startsWith("<svg") && theme.strip.includes('class="strip'), name);
  }
  const classicStrip = T.resolve("classic").strip;
  assert.ok(classicStrip.includes("strip-ruler") && !/\d/.test(classicStrip), "decorative ruler band has no false scale numbers");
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

const CUPCAKE = '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><polygon points="25,55 75,55 68,92 32,92" fill="#C98B4E"/>' +
  '<ellipse cx="50" cy="48" rx="30" ry="18" fill="#F7B6C8"/><circle cx="50" cy="26" r="7" fill="#C62828"/></svg>';
const BAKING = { base: "classic", name: { en: "Baking", es: "Repostería" }, accent: "#8E3B5E", accent2: "#B5541C", tint: "#FBEFF3",
  font: "Baloo 2", emblem: CUPCAKE, strip: "band",
  levels: { practice: { en: "Mix", es: "Mezclar" }, stretch: { en: "Bake", es: "Hornear" }, challenge: { en: "Decorate", es: "Decorar" } } };

test("a teacher's own theme sets its name, colours, font, picture, strip and level names", () => {
  const theme = T.resolve(BAKING);
  assert.deepEqual(theme.label, { en: "Baking", es: "Repostería" });
  assert.equal(theme.palette.accent, "#8E3B5E");
  assert.match(theme.display, /"Baloo 2"/);
  assert.match(T.fontLink(theme), /family=Baloo\+2/);
  assert.equal(theme.emblem, CUPCAKE);
  assert.match(theme.strip, /strip-band/);
  assert.equal(theme.levels.challenge.en, "Decorate");
});
test("any built-in strip can be used, and an unknown one is refused", () => {
  assert.match(T.resolve({ strip: "field" }).strip, /strip-field/);
  assert.equal(T.resolve({ strip: "none" }).strip, "");
  assert.throws(() => T.resolve({ strip: "lasers" }), /strip/);
});
test("a font name that is not a plain font name is refused", () =>
  assert.throws(() => T.resolve({ font: "Roboto&display=swap&x=<script>" }), /font/));
test("a picture may only use simple shapes", () => {
  for (const bad of ['<svg viewBox="0 0 10 10"><script>alert(1)</script></svg>',
                     '<svg viewBox="0 0 10 10"><circle r="3" onload="alert(1)"/></svg>',
                     '<svg viewBox="0 0 10 10"><image href="https://x.example/a.png"/></svg>',
                     '<svg viewBox="0 0 10 10"><rect width="5" height="5" fill="url(https://x.example)"/></svg>',
                     '<svg viewBox="0 0 10 10"><rect width="5" height="5" style="fill:red"/></svg>',
                     "<div>not a picture</div>"]) {
    assert.throws(() => T.resolve({ emblem: bad }), /picture/, bad);
  }
});
test("a theme given a name needs it in at least one language (the pack checker asks for each of the pack's)", () =>
  assert.throws(() => T.resolve({ name: {} }), /name/));

test("a teacher's theme can be named in any language", () => {
  const theme = T.resolve({ base: "classic", name: { ht: "Pen ak gato" }, levels: { practice: { ht: "Melanje" } } });
  assert.equal(theme.label.ht, "Pen ak gato");
  assert.equal(theme.levels.practice.ht, "Melanje");
});
test("a theme's name is refused when its language is not a language code", () => {
  assert.throws(() => T.resolve({ base: "classic", name: { english: "Baking" } }), /language code/);
});

const TINY_PNG_URI = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGMAAQAABQABDQottAAAAABJRU5ErkJggg==";

test("a theme accepts an embedded PNG, JPEG or WebP banner and refuses remote or non-raster URLs", () => {
  const theme = T.resolve({ base: "classic", banner: TINY_PNG_URI });
  assert.equal(theme.banner, TINY_PNG_URI);
  for (const bad of [
    "https://example.com/banner.png",
    "javascript:alert(1)",
    "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=",
    "assets/banner.png",
    "",
  ]) {
    assert.throws(() => T.resolve({ base: "classic", banner: bad }), /banner/, bad);
  }
});

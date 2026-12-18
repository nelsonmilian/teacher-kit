// Number and measurement pictures for the younger grades, each set out by the kit from the numbers its check reads:
// number lines of times, with a unit, upright or double; clocks that are digital or tell a.m. from p.m.; coins of
// three moneys, with or without their value on them; rulers at their true size with a real thing along them and
// units laid end to end; parts of a whole in other arrangements, hundredths, a fraction wall and area models;
// thermometers, jugs, dials, balances and calendars; and the things a young child counts on.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { loadMathEngineWasm, reportToKitResults } from "../../src/math_engine.mjs";
const require = createRequire(import.meta.url);
const K = require("../core.js");
const Figures = require("../figures.js");
const Pages = require("../pages.js");

const draw = (figure, answer) => Figures.draw(figure, null, ["en"], answer).html;
const attrs = (tag) => Object.fromEntries([...tag.matchAll(/([\w-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
const all = (html, name, css) => [...html.matchAll(new RegExp("<" + name + "\\b[^>]*>", "g"))].map((m) => attrs(m[0]))
  .filter((a) => css.split(" ").every((word) => (a.class || "").split(" ").includes(word)));
const texts = (html) => [...html.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]);
const checked = (html) => [...html.matchAll(/<text class="[^"]*\bchecked\b[^"]*"[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]);
const SVG = /^<svg class="figure figure-\w+( life)?" viewBox="[-\d. ]+" width="[\d.]+in" role="img" aria-label="[^"]*">[\s\S]*<\/svg>$/;
const inches = (html) => Number(/ width="([\d.]+)in"/.exec(html)[1]);
const notes = (figure) => K.plot.notes(figure, "The picture");
const wasm = await loadMathEngineWasm();
// One line of the language, reading a picture's values: the value as the key prints it, or why it is refused.
const value = (code, figure, given) => { const out = wasm.evalDsl(code, { ...(figure ? { figure } : {}), ...(given ? { given } : {}) }); return out.ok ? out.formatted : "ERROR " + out.error; };
function said(result) { return !result.ok ? result.notes.join(" ") : result.doubts.length ? "look: " + result.doubts.join(" ") : "ok"; }
// A problem checked as a pack is: its answer by the math engine, and what its pictures draw beside it.
function run(problem) {
  const pack = { checker: "dsl", langs: ["en"], problem: [{ id: "p", level: "practice", ...problem, text: typeof problem.text === "string" ? { en: problem.text } : problem.text }] };
  const results = reportToKitResults(wasm.checkPackJson(JSON.stringify(pack)), pack);
  return said(K.withDrawn(results, K.drawnChecks(pack, results))[0]);
}

/* ---------- number lines ---------- */

test("a line from one time to another counts in minutes and writes each tick as a time", () => {
  const html = draw({ line: ["9:45", "11:20"], labels: "all", hops: [["9:45", "10:00", "15"], ["10:00", "11:00", "60"]] });
  assert.match(html, SVG);
  const shown = texts(html);
  assert.ok(shown.includes("9:45") && shown.includes("11:20") && shown.includes("10:30"), shown.join(" "));
  assert.equal(all(html, "line", "tick").length, 20, "a tick every 5 minutes from 9:45 to 11:20");
  assert.equal(all(html, "path", "hop").length, 2);
  // Through noon on a 12-hour clock the times run on past 12, and a 24-hour line counts on to 18:00.
  assert.deepEqual(texts(draw({ line: ["11:30", "1:30"], step: 30, labels: "all" })), ["11:30", "12:00", "12:30", "1:00", "1:30"]);
  assert.deepEqual(texts(draw({ line: ["13:00", "18:00"], step: 60, labels: "all" })), ["13:00", "14:00", "15:00", "16:00", "17:00", "18:00"]);
  assert.equal(value("Time(figure.line[0]).until(Time(figure.line[1]))", { line: ["9:45", "11:20"] }), "95");
});

test("a line with a unit writes it with every number, and a box stands where a number is left for the student", () => {
  assert.deepEqual(texts(draw({ line: [0, 20], step: 5, labels: "all", unit: "$" })), ["$0", "$5", "$10", "$15", "$20"]);
  const sheet = draw({ line: [0, 100], step: 10, labels: "all", unit: "%", blank: [30, 70] });
  assert.equal(all(sheet, "rect", "blank").length, 2);
  assert.ok(!texts(sheet).includes("30%") && !texts(sheet).includes("70%"));
  // The key writes the number in its box.
  const key = draw({ line: [0, 100], step: 10, labels: "all", unit: "%", blank: [30, 70] }, "x");
  assert.deepEqual(checked(key), ["30%", "70%"]);
});

test("a double number line has a second scale along the same ticks, with its names at the left", () => {
  const figure = { line: [0, 20], step: 4, labels: "all", double: [0, 5], double_labels: [0, 1, 2, 3, 4], double_blank: [5], names: ["eggs", "cups"] };
  const sheet = draw(figure), key = draw(figure, "5");
  assert.equal(all(sheet, "line", "axis").length, 2, "two rails");
  assert.ok(["eggs", "cups"].every((name) => texts(sheet).includes(name)));
  assert.equal(all(sheet, "rect", "blank").length, 1);
  assert.deepEqual(checked(key), ["5"]);
  const money = draw({ line: [0, 60], step: 10, labels: "all", double: [0, 9], double_labels: "all", double_unit: "$" });
  assert.ok(["$1.50", "$4.50", "$9"].every((label) => texts(money).includes(label)), texts(money).join(" "));
});

test("an upright line stands on end, its numbers going up the page", () => {
  const html = draw({ line: [-20, 10], step: 5, labels: "all", upright: true, points: [[5, "bird"], [-12, "diver"]] });
  const axis = all(html, "line", "axis")[0];
  assert.equal(axis.x1, axis.x2, "the axis is upright");
  const at = (label) => Number(attrs(html.match(new RegExp('<text[^>]*>' + label + "</text>"))[0]).y);
  assert.ok(at("10") < at("0") && at("0") < at("-20"), "higher numbers stand higher");
});

test("a line takes up to 12 points, and names that would run into one another are set out in a row with a line to each dot", () => {
  const twelve = draw({ line: [-3, 3], step: "1/4", points: [-2, "-1 1/2", "-3/4", 0, "0.5", "1 1/4", 2, "2.5", "-2.75", "2.75", "0.25", "-0.25"] });
  assert.equal(all(twelve, "circle", "point").length, 12);
  const close = draw({ line: [2, 4], step: "1/2", labels: "all", points: [["2.83", "2√2"], ["3.14", "π"], ["3.16", "√10"]] });
  assert.equal(all(close, "line", "lead").length, 2, "the two names over dots that nearly touch are led to them");
  const apart = draw({ line: [0, 10], labels: "all", points: [[2, "A"], [5, "B"], [9, "C"]] });
  assert.equal(all(apart, "line", "lead").length, 0);
});

test("numbers on every tick thin out where they would collide, and the two ends keep theirs", () => {
  const shown = texts(draw({ line: [0, 400], step: 10, labels: "all" }));
  assert.ok(shown.length < 41 && shown[0] === "0" && shown[shown.length - 1] === "400", shown.join(" "));
  assert.ok(shown.every((label) => Number(label) % 50 === 0), shown.join(" "));
});

/* ---------- clocks ---------- */

test("a clock tells a.m. from p.m., shows a 24-hour time by its hands, and is a display with as = digital", () => {
  const evening = draw({ clock: "7:15 p.m." }), late = draw({ clock: "15:40" }), plain = draw({ clock: "3:40" });
  assert.ok(texts(evening).includes("p.m."));
  const hands = (html) => all(html, "line", "hand").map((hand) => [Math.round(Number(hand.x2)), Math.round(Number(hand.y2))]);
  assert.deepEqual(hands(late), hands(plain), "15:40 stands where 3:40 does");
  const display = draw({ clock: "10:05 a.m.", as: "digital" });
  assert.equal(all(display, "rect", "lcd").length, 1);
  assert.ok(texts(display).includes("10:05") && texts(display).includes("a.m."));
  assert.ok(texts(draw({ clock: "", as: "digital" })).includes(":"));
});

test("a time is written on the other clock with as", () => {
  assert.equal(value('Time("7:15 p.m.").as("24")'), "19:15");
  assert.equal(value('Time("19:15").as("12")'), "7:15 p.m.");
  assert.equal(value('Time("12:05 a.m.").as("24")'), "0:05");
  assert.match(value('Time("7:15").as("24")'), /^ERROR .*no a\.m\. or p\.m\./);
  assert.equal(run({ text: "Write 7:15 p.m. on a 24-hour clock.", answer: "19:15", figure: { clock: "7:15 p.m." }, check: 'Time(figure.clock).as("24")' }), "ok");
});

/* ---------- money ---------- */

test("coins are drawn to scale in their metal, with no value on them when values = false", () => {
  const valued = draw({ money: ["penny", "nickel", "dime", "quarter", "half dollar", "dollar coin"] });
  assert.ok(["1¢", "5¢", "10¢", "25¢", "50¢", "$1"].every((label) => texts(valued).includes(label)), texts(valued).join(" "));
  const bare = draw({ money: ["quarter", "dime", "nickel", "penny"], values: false });
  assert.deepEqual(texts(bare), []);
  const radius = (html, n) => Number(all(html, "circle", "coin")[n].r);
  assert.ok(radius(bare, 1) < radius(bare, 3) && radius(bare, 3) < radius(bare, 2) && radius(bare, 2) < radius(bare, 0), "a dime is the smallest and a quarter the largest");
  assert.equal(all(bare, "circle", "copper").length, 1, "the penny is copper");
  assert.equal(all(bare, "circle", "reeded").length, 2, "the dime and the quarter have milled edges");
});

test("each coin is drawn with the value the math engine's coin gives it", () => {
  const worth = (name) => { const out = wasm.evalDsl('coin("' + name + '")'); assert.ok(out.ok, out.error); return Number(out.formatted); };
  for (const name of ["quarter", "dime", "nickel", "penny"]) { assert.ok(Figures.draw({ money: [name] }).html.includes(">" + worth(name) + "¢<"), name); }
  assert.deepEqual(Figures.COINS.map((name) => [name, worth(name)]), [["penny", 1], ["nickel", 5], ["dime", 10], ["quarter", 25], ["half dollar", 50], ["dollar coin", 100]]);
});

test("coins of the euro and the pound are drawn as they are, and coin knows what each is worth", () => {
  const pounds = draw({ money: ["£2", "£1", "50p", "20p", 10], currency: "pound" });
  // The 50p and the 20p have seven sides, the £1 twelve.
  const sides = all(pounds, "polygon", "coin").map((p) => p.points.trim().split(/\s+/).length);
  assert.deepEqual(sides.sort((a, b) => a - b), [7, 7, 12]);
  assert.ok(texts(pounds).includes("£10"), "a note");
  assert.ok(texts(draw({ money: ["€2", "50c", 5], currency: "euro" })).includes("€5"));
  assert.equal(value('sum(map(figure.money, "name", coin(name)))', { money: ["£1", "50p", "20p", "5p", "1p"] }), "176");
  assert.equal(value('coin("€2") + coin("half dollar") + coin("dollar coin")'), "350");
  assert.deepEqual(Figures.MONEY.pound, ["1p", "2p", "5p", "10p", "20p", "50p", "£1", "£2"]);
});

/* ---------- rulers and units laid end to end ---------- */

test("a ruler at its true size prints an inch to the inch, and a young sheet does not enlarge it", () => {
  const inch = draw({ ruler: 6, marks: "1/8", life_size: "in" }), cm = draw({ ruler: 15, marks: "1/10", life_size: "cm" });
  assert.match(inch, /^<svg class="figure figure-ruler life"/);
  // Six inches, with the ruler's ends past 0 and 6 and a little room round it.
  assert.ok(inches(inch) > 6.3 && inches(inch) < 6.8, String(inches(inch)));
  assert.ok(inches(cm) > 15 / 2.54 + 0.3 && inches(cm) < 15 / 2.54 + 0.8, String(inches(cm)));
  assert.ok(inches(draw({ ruler: 6 })) < 6, "a ruler that is only a picture is smaller");
});

test("a ruler marks sixteenths, reaches 30 units and lays a real thing along its edge", () => {
  const sixteenths = draw({ ruler: 4, unit: "in", marks: "1/16" });
  assert.equal(all(sixteenths, "line", "tick").length, 65);
  const long = draw({ ruler: 30, unit: "cm", measure: [[0, 17], [0, 9]], as: ["green leaf", "fish"] });
  assert.ok(texts(long).includes("30"));
  assert.equal(all(long, "g", "thing").length, 2, "the leaf and the fish");
  assert.equal(all(draw({ ruler: 6, measure: [0, "4 3/4"], as: "crayon" }), "g", "thing").length, 1);
});

test("units laid end to end are as many as the thing is long, touching", () => {
  const html = draw({ span: 5, of: "crayon", with: "cube" });
  assert.equal(all(html, "g", "thing").length, 6, "the crayon and five cubes");
  assert.equal(all(draw({ span: 8 }), "g", "thing").length, 8);
  assert.equal(all(draw({ span: 8 }), "rect", "measure").length, 1, "a bar when no thing is named");
});

/* ---------- parts of a whole ---------- */

test("a whole is cut into a grid, a shape of equal sides or unequal parts, and a decimal or a percent is hundredths", () => {
  const on = (html) => all(html, "rect", "part on").length + all(html, "path", "part on").length;
  assert.equal(on(draw({ shaded: "0.37" })), 37);
  assert.equal(all(draw({ shaded: "45%" }), "rect", "part").length, 100);
  assert.equal(on(draw({ shaded: "0.7" })), 7);
  assert.equal(on(draw({ shaded: "1.25" })), 125);
  const grid = draw({ shaded: "5/12", as: "grid", across: 4 });
  assert.equal(new Set(all(grid, "rect", "part").map((part) => part.x)).size, 4, "four columns");
  assert.equal(all(draw({ shaded: "3/8", as: "square" }), "path", "part").length, 8);
  assert.equal(on(draw({ shaded: "2/3", as: "triangle" })), 2);
  const uneven = all(draw({ shaded: "1/4", unequal: true }), "rect", "part").map((part) => Number(part.width));
  assert.ok(new Set(uneven.map(Math.round)).size > 1, "the parts are not one size");
  assert.equal(value("figure.shaded", { shaded: "37%" }), "37/100");
});

test("a fraction wall has a whole in each row cut into equal parts, each named, and shades what it is told", () => {
  const html = draw({ fraction_wall: [1, 2, 3, 4, 6, 8], shade: ["1/6", "3/8"] });
  assert.equal(all(html, "rect", "part").length, 24);
  assert.equal(all(html, "rect", "part on").length, 4);
  const rows = (html) => [...new Set(all(html, "rect", "part").map((part) => part.y))].length;
  assert.equal(rows(html), 6);
  // Every row is the same length.
  const ends = {};
  all(html, "rect", "part").forEach((part) => { ends[part.y] = Math.max(ends[part.y] || 0, Number(part.x) + Number(part.width)); });
  assert.equal(new Set(Object.values(ends).map(Math.round)).size, 1);
  assert.equal(texts(draw({ fraction_wall: [2, 3, 6], labels: false })).length, 0);
});

test("an area model takes each side apart and works out every cell, which the key shows and the worksheet leaves empty", () => {
  const model = (sides, as) => K.diagram.areaModel({ area_model: sides, as: as });
  const whole = model([23, 14]);
  assert.deepEqual([whole.across, whole.down, whole.cells, whole.total], [["20", "3"], ["10", "4"], [["200", "30"], ["80", "12"]], "322"]);
  assert.deepEqual(model(["x + 3", "x + 2"]).cells, [["x^2", "3x"], ["2x", "6"]]);
  assert.equal(model(["x + 3", "x + 2"]).total, "x^2 + 5x + 6");
  assert.deepEqual(model(["2.4", "1.5"]).cells, [["2", "0.4"], ["1", "0.2"]]);
  assert.equal(model(["2.4", "1.5"]).total, "3.6");
  assert.deepEqual(model(["2 1/2", "1 1/4"]).cells, [["2", "1/2"], ["1/2", "1/8"]]);
  assert.deepEqual(model([[10, 10, 3], 6]).cells, [["60", "60", "18"]]);
  assert.deepEqual(model(["2/3", "1/4"]).fractions, { across: [2, 3], down: [1, 4] });
  const lattice = model([478, 36], "lattice").lattice;
  assert.deepEqual(lattice.cells, [[[1, 2], [2, 1], [2, 4]], [[2, 4], [4, 2], [4, 8]]]);
  assert.deepEqual([lattice.left.join(""), lattice.bottom.join("")], ["17", "208"]);
  assert.deepEqual(model([23]).notes.length, 1);
  assert.match(notes({ area_model: ["(x + 1)(x + 2)", 3] }).join(" "), /brackets/);
  const sheet = draw({ area_model: [23, 14] }), key = draw({ area_model: [23, 14] }, "322");
  assert.ok(!texts(sheet).includes("200"));
  assert.deepEqual(checked(key).sort(), ["12", "200", "30", "80"]);
  assert.ok(texts(draw({ area_model: [23, 14], products: true })).includes("200"));
});

/* ---------- tools that are read ---------- */

test("a thermometer, a jug and a dial show their reading on their scale, and an empty one has none", () => {
  const level = (html) => Number(all(html, "rect", "mercury")[0].y);
  const warm = draw({ thermometer: 30, scale: [-10, 40] }), cold = draw({ thermometer: 0, scale: [-10, 40] });
  assert.ok(level(warm) < level(cold), "the liquid stands higher when it is warmer");
  assert.ok(texts(draw({ thermometer: 23, scale: [-10, 40], unit: "°C" })).includes("°C"));
  assert.equal(all(draw({ beaker: 350, scale: [0, 500] }), "path", "liquid").length, 1);
  assert.equal(all(draw({ beaker: "", scale: [0, 500] }), "path", "liquid").length, 0);
  assert.equal(all(draw({ dial: "3.5", scale: [0, 10] }), "line", "hand").length, 1);
  assert.equal(all(draw({ dial: "", scale: [0, 10] }), "line", "hand").length, 0);
  assert.equal(all(draw({ dial: 240, scale: [0, 500], step: 100, as: "scale" }), "rect", "pan").length, 3);
  assert.equal(value("figure.scale[1] - figure.beaker", { beaker: 350, scale: [0, 500] }), "150");
});

test("a balance goes down on the side it is told, and what is not a thing by name is a weight with words on it", () => {
  const beam = (html) => all(html, "line", "beam")[0];
  const left = beam(draw({ balance: [["apple"], ["cube", "cube", "cube"]], tilt: "left" }));
  assert.ok(Number(left.y1) > Number(left.y2), "the left end is lower");
  const level = draw({ balance: [["x", "x", "1"], ["7"]] });
  assert.equal(beam(level).y1, beam(level).y2);
  assert.deepEqual(texts(level).sort(), ["1", "7", "x", "x"]);
});

test("a calendar sets a month out from the day its first falls on, and weekday finds the day of the week", () => {
  const march = draw({ calendar: "2027-03", marked: [12] });
  assert.ok(texts(march).includes("March 2027"));
  assert.ok(texts(march).includes("31") && !texts(march).includes("32"));
  assert.equal(all(march, "circle", "day-ring").length, 1);
  assert.equal(value("weekday(figure.calendar, 12)", { calendar: "2027-03" }), "Friday");
  assert.equal(value('weekday("2026-12-08")'), "Tuesday");
  assert.equal(value("weekday(figure.calendar, 1)", { calendar: [30, "wednesday"] }), "Wednesday");
  assert.match(value("weekday(figure.calendar, 31)", { calendar: [30, "wednesday"] }), /^ERROR .*1 to 30/);
  // A month of six weeks has six rows of days, and with start = "monday" Monday comes first.
  const august = draw({ calendar: "2026-08", start: "monday" });
  assert.equal(all(august, "rect", "part").length, 42);
  assert.equal(texts(august)[1], "Mon");
});

/* ---------- things a young child counts on ---------- */

test("dice, dominoes, fingers, beads and cube trains are drawn from their numbers", () => {
  assert.equal(all(draw({ dice: [3, 4] }), "circle", "pip").length, 7);
  assert.equal(all(draw({ domino: [[3, 5], [0, 2]] }), "circle", "pip").length, 10);
  const longFingers = (html) => all(html, "rect", "hand-skin").filter((finger) => Number(finger.width) < 10 && Number(finger.height) > 30).length;
  assert.equal(longFingers(draw({ fingers: 3 })), 3);
  assert.equal(longFingers(draw({ fingers: 7 })), 6, "all four fingers of one hand, its thumb out too, and two of the other");
  const thumbs = (html) => all(html, "path", "thumb").map((thumb) => Math.abs(Number(/L (-?[\d.]+)/.exec(thumb.d)[1]) - Number(/M (-?[\d.]+)/.exec(thumb.d)[1])));
  assert.ok(thumbs(draw({ fingers: 7 }))[0] > 15 && thumbs(draw({ fingers: 7 }))[1] < 12, "the thumb is out on the hand of five only");
  assert.equal(all(draw({ beads: [7, 5] }), "circle", "bead").length, 12);
  assert.equal(all(draw({ beads: 12 }), "circle", "other").length, 5, "the colour changes every five");
  assert.equal(all(draw({ cube_train: [4, 3] }), "rect", "link").length, 14, "each cube and its stud");
});

test("a numeral to trace is a dotted line with a dot where the pencil starts, and a pattern that grows is its tiles", () => {
  const three = draw({ trace: 3, times: 4 });
  assert.equal(all(three, "path", "trace").length, 4);
  assert.equal(all(three, "circle", "pin").length, 4);
  assert.ok(draw({ trace: "A" }).includes('class="trace-text"'));
  const cross = draw({ growing: [[1], [1, 3, 1], [1, 1, 5, 1, 1], "?"], align: "middle" });
  assert.equal(all(cross, "rect", "tile").length, 1 + 5 + 9);
  assert.equal(all(cross, "rect", "blank").length, 1);
  assert.equal(value("sum(figure.growing[2])", { growing: [[1], [1, 3, 1], [1, 1, 5, 1, 1]] }), "9");
});

test("a group of none is an empty plate, a path counts back or by a step, and a pattern can be numerals", () => {
  const plates = draw({ objects: [3, 0], as: "apple" });
  assert.equal(all(plates, "rect", "plate").length, 2);
  assert.equal(all(plates, "g", "thing").length, 3);
  const back = draw({ path: 10, from: 20, step: -1, missing: [17, 16] });
  assert.deepEqual(texts(back), ["20", "19", "18", "15", "14", "13", "12", "11"]);
  assert.deepEqual(checked(draw({ path: 10, from: 20, step: -1, missing: [17, 16] }, "17, 16")), ["17", "16"]);
  assert.ok(texts(draw({ path: 12, from: 5, step: 5 })).includes("60"));
  const numerals = draw({ pattern: [2, 4, 6, "?"] }, "8");
  assert.ok(numerals.includes(">8<"));
  assert.equal(run({ text: "What comes next?", answer: "8", figure: { pattern: [2, 4, 6, "?"] }, check: "figure.pattern[2] + (figure.pattern[2] - figure.pattern[1])" }), "ok");
  // The child writes on the path and on the line, so a young sheet adds no box to write in.
  assert.ok(Figures.writtenOn({ path: 10, missing: [4] }) && Figures.writtenOn({ trace: 3 }) && Figures.writtenOn({ line: [0, 10], blank: [4] }));
  assert.ok(!Figures.writtenOn({ path: 10 }) && !Figures.writtenOn({ line: [0, 10] }));
});

test("something written can be a thing to pick or to match, and a figure can be open or curved", () => {
  const pick = draw({ pick: [{ label: "three" }, { label: "3:00" }, 3] }, "1");
  assert.ok(texts(pick).includes("three") && texts(pick).includes("3:00"));
  assert.equal(all(pick, "ellipse", "ring").length, 1);
  const open = draw({ shape: [[0, 0], [4, 0], [4, 3], [1, 4]], open: true });
  assert.equal(all(open, "path", "open-line").length, 1);
  assert.equal(all(open, "polygon", "outline").length, 0);
  assert.match(draw({ shape: [[0, 0], [4, 0], [5, 3], [2, 5], [0, 3]], curved: true }), /<path class="outline" d="M [^"]* C [^"]*Z"/);
});

test("a key's picture of these kinds is confirmed, and its tool reads what the problem asks", () => {
  assert.equal(run({ text: "How many cents?", answer: "41", figure: { money: ["quarter", "dime", "nickel", "penny"], values: false }, check: 'sum(map(figure.money, "name", coin(name)))' }), "ok");
  assert.equal(run({ text: "What is 23 × 14?", answer: "322", figure: { area_model: [23, 14] }, check: "figure.area_model[0] * figure.area_model[1]" }), "ok");
  assert.equal(run({ text: "What does the scale show?", answer: "3.5", figure: { dial: "3.5", scale: [0, 10] }, check: "figure.dial" }), "ok");
  assert.match(run({ text: "What does the scale show?", answer: "4", figure: { dial: "3.5", scale: [0, 10] }, check: "figure.dial" }), /states 4/);
  assert.equal(run({ text: "What day is the 12th?", answer: "Friday", figure: { calendar: "2027-03" }, check: "weekday(figure.calendar, 12)" }), "ok");
});

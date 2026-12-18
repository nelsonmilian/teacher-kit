// Math typed on a page and not worked out by a check: each equation of numbers in a problem's words, hints and steps,
// in what an open problem's key shows, in the words of an activity card, a page to print, a lesson plan, a lesson and a
// story, worked out by the kit; and the LaTeX of all of them, read for what MathJax cannot typeset.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { loadMathEngineWasm, reportToKitResults } from "../../src/math_engine.mjs";
const require = createRequire(import.meta.url);
const K = require("../core.js");
const Stage = require("../stage.js");
const wasm = await loadMathEngineWasm();

// A pack checked as check_answers.mjs checks it: its answers by the math engine, and what its page draws and typesets
// beside them.
function checked(pack) {
  pack = { checker: "dsl", langs: ["en"], ...pack };
  const results = reportToKitResults(wasm.checkPackJson(JSON.stringify(pack)), pack);
  return K.withDrawn(results, K.drawnChecks(pack, results));
}
const RIGHT = { id: "p1", level: "practice", answer: "18", check: "3 * 6", text: { en: "Find 3 × 6." } };
const doubts = (problem) => checked({ problem: [{ ...RIGHT, ...problem }] })[0].doubts.join(" ");
const notes = (problem) => checked({ problem: [{ ...RIGHT, ...problem }] })[0].notes.join(" ");

test("an equation of numbers that does not hold is said, with what its sides come to", () => {
  assert.deepEqual(K.typedWrong("So 3 × 6 = 15."), ["3 × 6 = 15, where 3 × 6 is 18"]);
  assert.deepEqual(K.typedWrong("Hint: 5 + 5 + 5 = 16."), ["5 + 5 + 5 = 16, where 5 + 5 + 5 is 15"]);
  assert.deepEqual(K.typedWrong("\\(\\frac{3}{6} + \\frac{2}{6} = \\frac{5}{12}\\)"), ["3/6 + 2/6 = 5/12, where 3/6 + 2/6 is 5/6"]);
  assert.deepEqual(K.typedWrong("The answer: 17 × 23 = 381"), ["17 × 23 = 381, where 17 × 23 is 391"]);
  assert.deepEqual(K.typedWrong("\\(3 \\times 4 = 12 = 6 \\times 3\\)"), ["3 × 4 = 12 = 6 × 3, where 6 × 3 is 18"]);
  assert.deepEqual(K.typedWrong("1,200 + 300 = 1,600"), ["1,200 + 300 = 1,600, where 1,200 + 300 is 1500"]);
  assert.match(K.typedWrong("1/3 = 0.33")[0], /rounded number is written with ≈/);
  assert.deepEqual(K.typedWrong("\\(12 \\text{ cm} + 3 \\text{ cm} = 16 \\text{ cm}\\)"), ["12 cm + 3 cm = 16 cm, where 12 cm + 3 cm is 15"]);
  assert.deepEqual(K.typedWrong("\\(\\frac{\\color{#2F8F46}{24}}{\\color{#2C64A8}{18}} = \\frac{4}{5}\\)").length, 1);
  // A unit on one side only names what the number counts.
  assert.deepEqual(K.typedWrong("\\(2 \\times (5 \\times 3) = 31\\text{ sq ft}\\)"), ["2 × (5 × 3) = 31 sq ft, where 2 × (5 × 3) is 30"]);
  assert.deepEqual(K.typedWrong("\\(3 + 4 = 8\\text{ apples}\\)"), ["3 + 4 = 8 apples, where 3 + 4 is 7"]);
});

test("an equation that holds, or that the kit cannot read as numbers alone, is left as it is", () => {
  for (const line of ["3 × 6 = 18", "Maya has 3 + 4 = 7 apples.", "3 × 4 = 12 eggs", "50% + 25% = 75%", "50% of 80 = 40", "half of 10 = 5",
    "2:3 = 4:6", "1:30 = 90 minutes", "60 + 60 = 2 hours", "4 × 25 = 1 hundred", "4 x 3 + 1 = 13", "x + 3 = 7", "\\(2x + 3 = 11\\)", "page 10 = 5",
    "1/3 = 0.333...", "$3 + $4 = $7", "1 1/2 + 1/2 = 2", "\\(\\frac{7}{5} = 1\\frac{2}{5}\\)", "\\(\\sqrt{2} \\cdot \\sqrt{8} = 4\\)", "6/12 = June 12",
    "\\(10 - 3 = {}\\)", "\\(60 \\text{ min} = 1 \\text{ h}\\)", "\\(90^\\circ + 45^\\circ = 135^\\circ\\)", "\\(3 + 4 \\neq 8\\)",
    "\\(60 + 60 = 2\\text{ hours}\\)", "\\(12 \\times 12 = 1\\text{ sq ft}\\)", "\\(5 \\times 6 = 30\\text{ ft}^2\\)", "\\(6 + 6 = 1\\text{ dozen}\\)",
    'Sam wrote "3 × 6 = 15" on the board.', "Sam wrote “3 × 6 = 15” on the board.", "\\(\\frac{\\color{#2F8F46}{24}}{\\color{#2C64A8}{18}} = \\frac{4}{3}\\)"]) {
    assert.deepEqual(K.typedWrong(line), [], line);
  }
});

test("a language that writes 2,5 for two and a half is read its way", () => {
  const marks = { decimal: ",", thousands: "." };
  assert.deepEqual(K.typedWrong("2,5 + 2,5 = 5", marks), []);
  assert.deepEqual(K.typedWrong("1.500 + 500 = 2.000", marks), []);
  assert.equal(K.typedWrong("2,5 + 2,5 = 6", marks).length, 1);
});

test("LaTeX MathJax cannot typeset is said, and LaTeX it can is not", () => {
  const said = (text) => K.texWrong(text).join(" ");
  assert.match(said("Find \\(\\frac{25}{100\\) of 80."), /leaves a brace open/);
  assert.match(said("\\(\\frac{1}{2}\\) and \\(3"), /\\\( with no \\\) to close it/);
  assert.match(said("\\(50% \\text{ of } 80\\)"), /bare %/);
  assert.match(said("\\(\\left( 2 + 3\\)"), /1 \\left and 0 \\right/);
  assert.match(said("\\(\\begin{bmatrix} 1 \\end{matrix}\\)"), /go in pairs/);
  assert.match(said("\\(\\fracc{1}{2}\\)"), /MathJax does not know.*\\fracc/);
  assert.match(said("\\(a & b\\)"), /& outside a table/);
  assert.match(said("\\(x^2^3\\)"), /two exponents/);
  assert.match(said("\\(\\frac{1}\\)"), /\\frac without its two parts/);
  assert.match(said("\\(3 # 4\\)"), /bare #/);
  for (const good of ["\\(50\\% \\text{ of } 80\\)", "\\(\\angle ABC \\cong \\angle DEF\\)", "\\(\\color{#2F8F46}{24}\\)", "\\(\\degree\\)", "\\(\\ce{H2O}\\)",
    "\\(\\begin{cases} x & y \\\\ z & w \\end{cases}\\)", "\\(\\frac12 + \\sqrt2\\)", "\\(\\overrightarrow{AB} \\parallel \\overline{CD}\\)"]) {
    assert.deepEqual(K.texWrong(good), [], good);
  }
  assert.deepEqual(K.texWrong("\\(\\half\\)", K.texDefined(["\\(\\newcommand{\\half}{\\frac12}\\)"])), []);
});

test("a step, a hint or a line of the solution that does not add up, once its values are written in, is a doubt", () => {
  const eggs = { answer: "3", check: 'keep("groups", given.eggs / given.per)\ngiven.eggs / given.per', given: { eggs: 9, per: 3 },
    text: { en: "{given.eggs} eggs, {given.per} in a box. How many boxes?" } };
  assert.match(doubts({ ...eggs, solution: { en: ["{given.eggs} - {given.per} = {kept.groups}"] } }), /The solution, step 1 writes 9 - 3 = 3, where 9 - 3 is 6/);
  assert.equal(doubts({ ...eggs, solution: { en: ["{given.eggs} ÷ {given.per} = {kept.groups}"] } }), "");
  assert.match(doubts({ hints: { en: ["Add 6 three times.", "5 + 5 + 5 = 16", "Count by sixes."] } }), /Hint 2 writes 5 \+ 5 \+ 5 = 16/);
  assert.match(doubts({ steps: { en: ["3 × 6 = {}"] }, key_steps: { en: ["3 × 6 = 15"] } }), /key_steps, line 1 writes 3 × 6 = 15/);
  assert.equal(doubts({ steps: { en: ["3 × 6 = {}"] } }), "", "{} is the answer, 18");
  assert.match(doubts({ look_for: { en: ["Says 3 × 4 = 12 eggs and 3 × 6 = 15."] } }), /look_for, line 1/);
});

test("a mistake shown on purpose is not held to being true", () => {
  assert.equal(doubts({ form: "mistake", text: { en: "Sam wrote 3 × 6 = 15. What did he do?" }, steps: { en: ["3 × 6 = 15"] } }), "");
  assert.equal(doubts({ trap: { gives: "3 + 6", mistake: { en: "Adds: 3 + 6 = 18." } } }), "");
  assert.equal(doubts({ text: { en: 'Sam says "3 × 6 = 15". Is he right? Find 3 × 6.' } }), "");
});

test("LaTeX in any line of a problem that will not typeset fails it", () => {
  const read = checked({ problem: [{ ...RIGHT, hints: { en: ["Find \\(\\frac{25}{100\\) of 80.", "b", "c"] } }] })[0];
  assert.equal(read.ok, false);
  assert.match(read.notes.join(" "), /Hint 1 has LaTeX a page cannot typeset: .*leaves a brace open/);
  assert.match(notes({ part: undefined, look_for: { en: ["\\(\\degreee\\)"] } }), /look_for, line 1 has LaTeX/);
});

test("an open problem's key is held to its words: a number it shows and nothing ties to them is a doubt", () => {
  const dots = { id: "dots", level: "practice", open: true, text: { en: "Draw 4 dots in the frame." }, figure: { five_frame: 0 }, look_for: { en: ["Four dots."] } };
  const [fine] = checked({ problem: [{ ...dots, key_figure: { five_frame: 4 } }] });
  assert.deepEqual([fine.ok, fine.open, fine.doubts], [true, true, []]);
  const [three] = checked({ problem: [{ ...dots, key_figure: { five_frame: 3 } }] });
  assert.equal(three.ok, true);
  assert.match(three.doubts.join(" "), /key_figure has 3 .*does not state it/);
  const [counted] = checked({ problem: [{ id: "big", level: "practice", open: true, text: { en: "Explain how you find 17 × 23." }, look_for: { en: ["The answer is 381."] } }] });
  assert.match(counted.doubts.join(" "), /look_for says 381, which the problem does not state/);
  const [held] = checked({ problem: [{ id: "big", level: "practice", open: true, text: { en: "Explain how you find 17 × 23." }, look_for: { en: ["17 × 20 = 340 and 17 × 3 = 51, so 391."] } }] });
  assert.match(held.doubts.join(" "), /391/, "391 is worked out by nothing on its line");
  const [none] = checked({ problem: [{ id: "big", level: "practice", open: true, text: { en: "Explain how you find 17 × 23." }, look_for: { en: ["Splits 23 as 20 + 3: 17 × 20 = 340 and 17 × 3 = 51, and 340 + 51 = 391."] } }] });
  assert.deepEqual(none.doubts, []);
});

test("an open problem's check keeps the numbers its key shows", () => {
  const sum = { id: "sum", level: "practice", open: true, given: { a: 3, b: 4 }, text: { en: "Draw {given.a} dots and {given.b} more. Explain." },
    figure: { bond: ["?", "{given.a}", "{given.b}"] }, key_figure: { bond: ["{kept.dots}", "{given.a}", "{given.b}"] }, look_for: { en: ["Draws {kept.dots} dots in all."] },
    check: 'keep("dots", given.a + given.b)' };
  const [kept] = checked({ problem: [sum] });
  assert.deepEqual([kept.ok, kept.open, kept.doubts, kept.kept.dots.text], [true, true, [], "7"]);
  const [nothing] = checked({ problem: [{ ...sum, check: "given.a + given.b" }] });
  assert.equal(nothing.ok, false);
  assert.match(nothing.notes.join(" "), /keeps nothing/);
});

test("the words outside the problems are read: a focus names its mistake, an activity and a page to print are held to the truth", () => {
  const pack = { langs: ["en"], focus: { en: "Adds the denominators too: 3/5 + 4/5 = 7/10." },
    activity: [{ title: { en: "Doubles" }, goal: { en: "Say doubles." }, need: { en: ["Cards"] }, how: { en: ["Show 4 + 4 = 9.", "Say it."] } }],
    material: [{ title: { en: "Cards \\(\\frac{1}{2\\)" }, pieces: [1, 2] }] };
  const read = checked(pack);
  assert.deepEqual(read.map((r) => [r.id, r.words, r.ok]), [["activity 1", true, true], ["material 1", true, false]]);
  assert.match(read[0].doubts[0], /What to do, line 1 writes 4 \+ 4 = 9, where 4 \+ 4 is 8/);
  assert.match(read[1].notes[0], /The title has LaTeX a page cannot typeset/);
  const plan = checked({ langs: ["en"], problem: [RIGHT], lines: [{ where: "Step 2 (do)", text: { en: "Show 3/6 + 2/6 = 5/12." } },
    { where: "Mistake 1 (seen)", text: { en: "Writes 3/6 + 2/6 = 5/12." }, shown: true }] });
  assert.deepEqual(plan.map((r) => r.id), ["p1", "the lines"]);
  assert.deepEqual(plan[1].doubts, ["Step 2 (do) writes 3/6 + 2/6 = 5/12, where 3/6 + 2/6 is 5/6. Put the line right; where it shows a mistake on purpose, put the equation in quotation marks, as someone's words."]);
});

test("a story's kit works no math out, and the build reads its math and captions before the page is made", () => {
  const S = Stage.makeKit({ half: { text: "1/2", latex: "\\frac{1}{2}", number: 0.5 } });
  for (const name of ["F", "confirm"]) assert.equal(S[name], undefined, name);
  assert.equal(S.values.half.number, 0.5);
  assert.throws(() => S.values.third, /S.values has no third: declare it in checked.values/);
  const spec = { beats: [{ dur: 2, en: "So 2/3 + 1/3 = 3/6." }], math: { sum: ["\\frac{2}{3} + \\frac{1}{3} = 1", "#000"], wrong: ["23 \\times 4 = 812", "#f00", { mistake: true }],
    bad: ["23 \\times 4 = 812", "#f00"], broken: ["\\frac{1}{2", "#000"] } };
  const said = Stage.storyNotes(spec, ["en"], K);
  assert.equal(said.length, 3);
  assert.match(said[0], /^math bad shows 23 × 4 = 812, where 23 × 4 is 92/);
  assert.match(said[1], /^math broken has LaTeX that will not typeset/);
  assert.match(said[2], /^step 1 \(en\) says 2\/3 \+ 1\/3 = 3\/6/);
  // What the build reads is what the page may show: each piece of math, and each caption in each language shown.
  assert.deepEqual(Stage.storyTexts(spec, ["en"]), ["\\frac{2}{3} + \\frac{1}{3} = 1", "23 \\times 4 = 812", "23 \\times 4 = 812", "\\frac{1}{2", "So 2/3 + 1/3 = 3/6."]);
});

test("as it plays, a story shows only the math and the captions its build read", async () => {
  const story = () => ({ beats: [{ dur: 2, en: "Half the tail." }], camera: [[0, 640, 360, 1]], math: { half: ["\\frac{1}{2}", "#000"] }, draw() {} });
  const stopped = new Stage.Player({ lesson: story, langs: ["en"], read: ["\\frac{1}{2}"], stage: {} });
  // It refuses to start, and the page catches the refusal and says why (stage.test.mjs).
  await assert.rejects(stopped.start(), /The story was about to show a text the page's build did not read: "Half the tail."/);
  assert.equal(stopped.state, "stopped");
});

test("a line the key adds on a plane is a graph the words print, on an open problem and a checked one", () => {
  const plane = [[-5, 5], [-5, 5]];
  const open = (line, extra) => checked({ problem: [{ id: "g", level: "practice", open: true, text: { en: "Graph \\(y = 2x - 3\\)." }, figure: { plane },
    key_figure: { plane, lines: [line] }, look_for: { en: ["A line through the y-intercept."] }, ...extra }] })[0];
  assert.deepEqual(open([0, -3, 1, -1]).doubts, []);
  assert.match(open([0, -3, 1, -2]).doubts.join(" "), /The key draws y = x - 3, and the problem's words print y = 2x - 3/);
  // A key that draws another line says which in its words.
  const moved = { text: { en: "Move the line \\(y = 2x - 3\\) up 4, and graph it." }, look_for: { en: ["The line \\(y = 2x + 1\\)."] } };
  assert.deepEqual(open([0, 1, 1, 3], moved).doubts, []);
  const answered = (line) => checked({ problem: [{ id: "c", level: "practice", given: { b: -3 }, answer: "-3", check: "given.b",
    text: { en: "Graph \\(y = 2x - 3\\). Where does it cross the y-axis?" }, figure: { plane }, key_figure: { plane, lines: [line] } }] })[0];
  assert.deepEqual(answered([0, -3, 1, -1]).doubts, []);
  assert.match(answered([0, -3, 1, -2]).doubts.join(" "), /The key draws y = x - 3/);
});

test("an open part may cite what another part answers", () => {
  const [, , open] = checked({ problem: [{ id: "garden", level: "practice", given: { long: 8, wide: 5 }, text: { en: "A garden is {given.long} m by {given.wide} m." },
    part: [{ answer: "26", check: "2 * (given.long + given.wide)", text: { en: "How long is the fence?" } },
      { answer: "40", check: "given.long * given.wide", text: { en: "What is its area?" } },
      { open: true, text: { en: "Draw a garden with the same area and a shorter fence." }, look_for: { en: ["A fence shorter than 26 m round an area of 40 square m."] } }] }] });
  assert.deepEqual([open.id, open.open, open.doubts], ["garden.c", true, []]);
});

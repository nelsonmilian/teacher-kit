// Answers that are reasons: the kind of a shape and its lines of symmetry, always, sometimes or never decided by the
// kit, the unit and the mistake of a pattern, moves of the plane, the form of an argument, the kind of a study and a
// sample, and a proof in two columns read line by line. The math engine decides the reasons themselves. And the
// pictures and sheets that go with them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { K, wasm, checkDrawn } from "./helpers.mjs";
const require = createRequire(import.meta.url);
require("../themes.js");
const Figures = require("../figures.js");
const P = require("../pages.js");

// A pack checked as src/check_answers.mjs checks one: its answers by the Rust engine, and what its page draws by the
// code that draws it.
function checked(pack) {
  return checkDrawn({ checker: "dsl", ...pack });
}
// One line of the language: the value as the key prints it, or why it is refused.
const run = (code) => { const r = wasm.evalDsl(code, {}); return r.ok ? r.formatted : "error: " + r.error; };
const proved = (proof, prove, extra = {}) => checked({ problem: [{ id: "p", level: "practice", text: { en: "Write the proof." }, prove, proof, ...extra }] })[0];
const draw = (figure, answer) => Figures.draw(figure, null, ["en"], answer).html;
const count = (html, css) => (html.match(new RegExp('class="' + css + '[ "]', "g")) || []).length;

test("a shape is named and measured exactly from its corners, or by name", () => {
  assert.equal(run("Shape([[0, 0], [5, 0], [8, 4], [3, 4]]).name"), "rhombus");
  assert.equal(run("Shape([[0, 2], [1, 0], [0, -3], [-1, 0]]).name"), "kite");
  assert.equal(run("Shape([[0, 0], [6, 0], [6, 4], [0, 4]]).symmetry"), "2");
  assert.equal(run("Shape([[0, 0], [4, 0], [4, 4], [0, 4]]).symmetry"), "4");
  assert.equal(run("Shape([[0, 0], [6, 0], [5, 2], [1, 2]]).symmetry"), "1");
  assert.equal(run("Shape([[0, 0], [5, 0], [8, 4], [3, 4]]).symmetry"), "2");
  assert.equal(run('Shape("hexagon").symmetry'), "6");
  assert.equal(run("Shape([[0, 0], [6, 0], [6, 4], [0, 4]]).turns"), "2");
  assert.equal(run("Shape([[0, 0], [3, 0], [0, 4]]).byAngles"), "right");
  assert.equal(run("Shape([[0, 0], [4, 0], [2, 5]]).bySides"), "isosceles");
  assert.equal(run('if Shape("square").is("rectangle") { "yes" } else { "no" }'), "yes");
  assert.match(run("Shape([[0, 0], [4, 0], [0, 3], [5, 5]]).name"), /^error: .*cross/);
  assert.match(run("Shape([[0, 0], [4, 0], [0, 4], [4, 4]]).name"), /^error: .*enclose nothing/);
  assert.match(run('Shape([[0, 0], [2, 0], [2, 2], [0, 2]]).is("dragon")'), /^error: .*does not know the shape "dragon"/);
});

test("whether a square is a trapezoid turns on the definition, which the kit refuses to guess", () => {
  assert.match(run('Shape([[0, 0], [4, 0], [4, 4], [0, 4]]).is("trapezoid")'), /^error: .*definition/);
  assert.equal(run('if Shape([[0, 0], [4, 0], [4, 4], [0, 4]]).is("trapezoid", "inclusive") { "yes" } else { "no" }'), "yes");
  assert.match(run('always("parallelogram", "trapezoid")'), /^error: .*definition/);
  assert.equal(run('always("parallelogram", "trapezoid", "inclusive")'), "always");
  assert.equal(run('always("trapezoid", "kite", "exclusive")'), "never");
});

test("always, sometimes or never: one kind of shape against another", () => {
  for (const [code, want] of [['always("square", "rhombus")', "always"], ['always("rectangle", "square")', "sometimes"], ['always("kite", "rhombus")', "sometimes"],
    ['always("hexagon", "triangle")', "never"], ['always("right triangle", "equilateral triangle")', "never"], ['always("equilateral triangles", "acute triangles")', "always"],
    ['always("obtuse triangle", "isosceles")', "sometimes"], ['always("pentagon", "concave")', "sometimes"], ['always("square", "rhombus", "es")', "siempre"]]) {
    assert.equal(run(code), want, code);
  }
});

test("a claim about numbers is decided exactly for polynomials", () => {
  for (const [code, want] of [['claim(P("x^2"), ">=", P("x"), "real")', "sometimes"], ['claim(P("x^2 + 1"), ">", 0, "real")', "always"],
    ['claim(P("x^2"), ">", P("x"), Interval(0, 1, "()"))', "never"], ['claim(P("x^2 - 2x + 1"), ">=", 0, "real")', "always"],
    ['claim(P("x^2 - 2x + 1"), ">", 0, "real")', "sometimes"], ['claim(P("n^2 - 2"), "=", 0, "integer")', "never"],
    ['claim(P("x^2 - 1"), ">", 0, Interval(1, "inf", "()"))', "always"], ['claim(P("x^2 - 1"), ">", 0, Interval(1, "inf", "[)"))', "sometimes"],
    ['claim(P("(a + b)^2"), "=", P("a^2 + b^2"))', "sometimes"], ['claim(P("(a + b)^2"), "=", P("a^2 + 2a*b + b^2"))', "always"],
    ['divides(6, P("n^3 - n"), "integer")', "always"], ['divides(3, P("n^2 + 1"), "integer")', "never"], ['divides(2, P("n^2 + n"), "whole")', "always"],
    ['divides(4, P("n^2"), "odd")', "never"]]) {
    assert.equal(run(code), want, code);
  }
});

test("a check that types always, sometimes or never itself is refused or sent back", () => {
  const asked = (check) => checked({ problem: [{ id: "v", level: "practice", answer: "always", check, text: { en: "Always, sometimes or never: a square is a rhombus." } }] })[0];
  assert.equal(asked('"always"').ok, false);
  assert.ok(asked('if len([1, 2]) == 2 { "always" } else { "never" }').doubts.some((d) => /nothing the kit decides/.test(d)));
  const decided = asked('always("square", "rhombus")');
  assert.ok(decided.ok && decided.doubts.length === 0, JSON.stringify(decided));
});

test("a pattern's unit, what is missing, what comes next and the one thing out of place", () => {
  assert.equal(run('Pattern(["star", "heart", "heart", "star", "heart", "heart", "?"]).missing'), "star");
  assert.equal(run('Pattern(["star", "heart", "heart", "star", "heart", "heart"]).unit'), "star, heart, heart");
  assert.equal(run("Pattern([1, 2, 3, 1, 2, 3, 1]).next"), "2");
  assert.equal(run('Pattern(["a", "b", "a", "b"]).at(9)'), "a");
  assert.equal(run('Pattern(["red", "blue", "red", "blue", "blue", "blue", "red", "blue"]).mistake'), "5");
  assert.equal(run('Pattern(["red", "blue", "red", "blue", "blue", "blue", "red", "blue"]).belongs'), "red");
  assert.match(run('Pattern(["a", "b", "c", "d"]).unit'), /^error: .*No supported repeating pattern/);
});

test("moves of the plane, an argument's form, and the kinds of study and sample", () => {
  assert.equal(run('image([[1, 2], [4, 2]], "reflect over the x-axis", "translate 3, -2")'), "(4, -4), (7, -4)");
  assert.equal(run('image([1, 2], "rotate 90 about (1, 1)")'), "(0, 1)");
  assert.equal(run('image([2, 4], "dilate 1/2")'), "(1, 2)");
  assert.equal(run('inference(["p -> q", "~q"], "~p")'), "modus tollens");
  assert.equal(run('inference(["p -> q", "q"], "p")'), "affirming the consequent");
  assert.equal(run('inference(["p or q", "~q"], "p")'), "disjunctive syllogism");
  assert.equal(run('if follows(["p -> q", "q -> r"], "p -> r") { "valid" } else { "not valid" }'), "valid");
  assert.equal(run('study(record("assigned", true))'), "experiment");
  assert.equal(run('study(record("asked", true))'), "survey");
  assert.equal(run('sampling(record("groups", "each"))'), "stratified sample");
  assert.equal(run('sampling(record("every", 10))'), "systematic sample");
});

const VERTICAL = [["m∠1 + m∠2 = 180", "Linear pair"], ["m∠2 + m∠3 = 180", "Linear pair"], ["m∠1 + m∠2 = m∠2 + m∠3", "Substitution"],
  ["m∠1 = m∠3", "Subtraction property of equality"]];
const SAS = [["AM = MB", "Given"], ["CM = MD", "Given"], ["∠AMC ≅ ∠BMD", "Vertical angles"], ["△AMC ≅ △BMD", "SAS"], ["AC = BD", "CPCTC"]];

test("a proof that follows line by line is confirmed, in plain writing or in LaTeX", () => {
  const verticalFig = { geometry: [
    { point: "A", at: [0, 0] }, { point: "B", at: [6, 4] }, { point: "C", at: [0, 4] }, { point: "D", at: [6, 0] }, { point: "O", at: [3, 2] },
    { line: "AB" }, { line: "CD" }, { angle: "AOC", name: "1" }, { angle: "COB", name: "2" }, { angle: "BOD", name: "3" },
  ] };
  const sasExtra = {
    text: { en: "Given AM = MB and CM = MD." },
    figure: { geometry: [
      { point: "A", at: [0, 0] }, { point: "B", at: [4, 2] }, { point: "C", at: [0, 2] }, { point: "D", at: [4, 0] }, { point: "M", at: [2, 1] },
      { line: "AB" }, { line: "CD" }, { segment: "AC" }, { segment: "BD" },
    ] },
  };
  for (const [proof, prove, extra] of [
    [VERTICAL, "∠1 ≅ ∠3", { figure: verticalFig }],
    [VERTICAL.map(([s, r]) => [s.replace(/∠/g, "\\angle "), r]), "\\(\\angle 1 \\cong \\angle 3\\)", { figure: verticalFig }],
    [SAS, "AC ≅ BD", sasExtra],
    [[["AB = CB", "Given"], ["AD = CD", "Given"], ["BD = BD", "Reflexive property"], ["△ABD ≅ △CBD", "SSS"]], "△ABD ≅ △CBD", { text: { en: "Given AB = CB and AD = CD." } }],
    [[["m∠B = 90", "Given"], ["m∠E = 90", "Given"], ["AC = DF", "Given"], ["AB = DE", "Given"], ["△ABC ≅ △DEF", "HL"]], "△ABC ≅ △DEF", { text: { en: "Given m∠B = 90, m∠E = 90, AC = DF, and AB = DE." } }],
    [[["∠A ≅ ∠D", "Given"], ["∠B ≅ ∠E", "Given"], ["△ABC ∼ △DEF", "AA similarity"]], "△ABC ∼ △DEF", { text: { en: "Given ∠A ≅ ∠D and ∠B ≅ ∠E." } }],
    [[["3x + 5 = 17", { en: "Given", es: "Dado" }], ["3x = 12", { en: "Subtraction property", es: "Propiedad de la resta" }], ["x = 4", "Division property of equality"]], "x = 4", { text: { en: "Solve 3x + 5 = 17." } }],
    // The step of an induction, the sum so far written s, and an identity proved as it is stated.
    [[["s = k^2", "Inductive hypothesis"], ["s + 2k + 1 = k^2 + 2k + 1", "Addition property of equality"], ["k^2 + 2k + 1 = (k + 1)^2", "Factor"],
      ["s + 2k + 1 = (k + 1)^2", "Transitive property"]], "s + 2k + 1 = (k + 1)^2"],
    [[["(k + 1)^2 = (k + 1)(k + 1)", "Substitution"], ["(k + 1)(k + 1) = k^2 + 2k + 1", "Distributive property"], ["(k + 1)^2 = k^2 + 2k + 1", "Transitive property"]],
      "k^2 + 2k + 1 = (k + 1)^2"],
  ]) {
    const r = proved(proof, prove, extra);
    assert.ok(r.ok && r.proof && r.doubts.length === 0, JSON.stringify(r));
  }
  // Figure-dependent facts without figure geometry remain valid algebraically but carry a figure-verification doubt.
  for (const [proof, prove, extra] of [
    [[["m∠A = 60", "Given"], ["m∠B = 70", "Given"], ["m∠A + m∠B + m∠C = 180", "Triangle sum theorem"], ["m∠C = 50", "Substitution"]], "m∠C = 50", { text: { en: "Given m∠A = 60 and m∠B = 70." } }],
    [[["m∠ABD = 30", "Given"], ["m∠DBC = 50", "Given"], ["m∠ABD + m∠DBC = m∠ABC", "Angle addition postulate"], ["m∠ABC = 80", "Substitution"]], "m∠ABC = 80", { text: { en: "Given m∠ABD = 30 and m∠DBC = 50." } }],
    [[["P is on the perpendicular bisector of AB", "Given"], ["PA = PB", "Perpendicular bisector theorem"]], "PA = PB"],
  ]) {
    const r = proved(proof, prove, extra);
    assert.ok(r.ok && r.proof && r.doubts.some((d) => /figure geometry/.test(d)), JSON.stringify(r));
  }
});

test("a proof is refused at the line that does not follow, and where it ends on something else", () => {
  for (const [proof, prove, said] of [
    [VERTICAL, "m∠1 = m∠2", /ends with m∠1 = m∠3/],
    [[VERTICAL[0], VERTICAL[1], ["m∠1 = m∠2", "Substitution"]], "m∠1 = m∠2", /Line 3 .* does not follow/],
    [[["m∠1 = m∠2", "Linear pair"]], "m∠1 = m∠2", /Line 1 .* two angles that add to 180/],
    [[["3x + 5 = 17", "Given"], ["3x = 12", "Subtraction property"], ["x = 5", "Division property"]], "x = 5", /Line 3 .* does not follow/],
    [[SAS[0], SAS[1], SAS[2], ["△AMC ≅ △DMB", "SAS"]], "△AMC ≅ △DMB", /SAS needs/],
    // Two triangles that share a corner have two angles there: ∠M of one is not ∠M of the other.
    [[["AM = MB", "Given"], ["CM = MD", "Given"], ["△AMC ≅ △BMD", "SAS"]], "△AMC ≅ △BMD", /SAS needs/],
    [[["AB = DE", "Given"], ["BC = EF", "Given"], ["△ABC ≅ △DEF", "SSS"]], "△ABC ≅ △DEF", /SSS needs three pairs/],
    [[["AB = DE", "Given"], ["BC = EF", "Given"], ["∠C ≅ ∠F", "Given"], ["△ABC ≅ △DEF", "SSA"]], "△ABC ≅ △DEF", /do not make two triangles congruent/],
    [SAS.slice(0, 4).concat([["AC = MD", "CPCTC"]]), "AC = MD", /not a pair of parts that correspond/],
    [[["AB = 5", "Given"], ["BC = 7", "Given"], ["AB + CD = AC", "Segment addition"]], "AB + CD = AC", /end to end/],
    [[["s = k^2", "Inductive hypothesis"], ["s + 2k + 1 = k^2 + 2k", "Addition property of equality"]], "s + 2k + 1 = k^2 + 2k", /Line 2 .* does not follow/],
    [[["(k + 1)^2 = k^2 + 2k + 1", "Distributive property"]], "(k + 1)^2 = k^2 + 1", /ends with/]]) {
    const r = proved(proof, prove);
    assert.ok(!r.ok && r.notes.some((note) => said.test(note)), JSON.stringify(r));
  }
});

test("a reason the kit does not know, a statement in words and similarity by sides are sent back to be read", () => {
  for (const [proof, prove, said] of [
    [[VERTICAL[0], VERTICAL[1], ["m∠1 = m∠3", "Because I said so"]], "m∠1 = m∠3", /does not know the reason on line 3/],
    [[["AB ∥ CD", "Corresponding angles"], ["m∠1 = m∠2", "Corresponding angles"]], "m∠1 = m∠2", /Line 1 .* does not read/],
    [[["AB = 2DE", "Given"], ["AC = 2DF", "Given"], ["∠A ≅ ∠D", "Given"], ["△ABC ∼ △DEF", "SAS similarity"]], "△ABC ∼ △DEF", /sides in proportion/]]) {
    const r = proved(proof, prove);
    assert.ok(r.ok && r.doubts.some((d) => said.test(d)), JSON.stringify(r));
  }
});

test("a reason is read in English or Spanish, without the words that only say what kind of fact it is", () => {
  const verticalFig = { geometry: [
    { point: "A", at: [0, 0] }, { point: "B", at: [6, 4] }, { point: "C", at: [0, 4] }, { point: "D", at: [6, 0] }, { point: "O", at: [3, 2] },
    { line: "AB" }, { line: "CD" }, { angle: "AOC", name: "1" }, { angle: "COB", name: "2" }, { angle: "BOD", name: "3" },
  ] };
  const sasExtra = {
    text: { en: "Given AM = MB and CM = MD." },
    figure: { geometry: [
      { point: "A", at: [0, 0] }, { point: "B", at: [4, 2] }, { point: "C", at: [0, 2] }, { point: "D", at: [4, 0] }, { point: "M", at: [2, 1] },
      { line: "AB" }, { line: "CD" }, { segment: "AC" }, { segment: "BD" },
    ] },
  };
  const vertical = (pair, take) => [["m∠1 + m∠2 = 180", pair], ["m∠2 + m∠3 = 180", pair], ["m∠1 + m∠2 = m∠2 + m∠3", "Substitution"], ["m∠1 = m∠3", take]];
  const sas = (angles, triangles) => [["AM = MB", "Given"], ["CM = MD", "Given"], ["∠AMC ≅ ∠BMD", angles], ["△AMC ≅ △BMD", triangles], ["AC = BD", "CPCTC"]];
  for (const [proof, prove, extra] of [
    [vertical("Linear Pair Postulate", "Subtraction Property of Equality"), "m∠1 = m∠3", { figure: verticalFig }],
    [sas("Vertical Angles Theorem", "SAS Congruence Postulate"), "AC = BD", sasExtra],
    [sas("Ángulos opuestos por el vértice", "Postulado LAL"), "AC = BD", sasExtra],
    [[["m∠B = 90", "Given"], ["m∠E = 90", "Given"], ["AC = DF", "Given"], ["AB = DE", "Given"], ["△ABC ≅ △DEF", "Hypotenuse-Leg Theorem"]], "△ABC ≅ △DEF", { text: { en: "Given m∠B = 90, m∠E = 90, AC = DF, and AB = DE." } }],
  ]) {
    const r = proved(proof, prove, extra);
    assert.ok(r.ok && r.proof && r.doubts.length === 0, JSON.stringify(r));
  }
  for (const [proof, prove, extra] of [
    [vertical("Definition of Supplementary Angles", "Propiedad de la resta"), "m∠1 = m∠3", { figure: verticalFig }],
    [vertical("Same-Side Interior Angles Theorem", "Subtraction property"), "m∠1 = m∠3", { figure: verticalFig }],
    [[["M is the midpoint of AB", "Given"], ["AM = MB", "Def. of midpoint"]], "AM = MB", {}],
  ]) {
    const r = proved(proof, prove, extra);
    assert.ok(r.ok && r.proof && r.doubts.some((d) => /figure geometry/.test(d)), JSON.stringify(r));
  }
  // Each is read as the kind of fact it names, and held to the form that kind gives.
  assert.match(proved([["m∠1 = m∠2", "Linear Pair Postulate"]], "m∠1 = m∠2").notes.join(" "), /does not have the form that reason gives: two angles that add to 180/);
  assert.match(proved([["m∠1 + m∠2 = 180", "Vertical Angles Theorem"]], "m∠1 + m∠2 = 180").notes.join(" "), /does not have the form that reason gives: two angles equal/);
  assert.match(proved([["AM = CD", "Def. of midpoint"]], "AM = CD").notes.join(" "), /does not have the form that reason gives: two segments from the midpoint equal/);
  // A theorem the kit does not know is not taken for one it knows because their words are alike.
  for (const reason of ["Converse of the Corresponding Angles Postulate", "Inscribed angle theorem"]) {
    assert.match(proved([["m∠1 = m∠2", reason]], "m∠1 = m∠2").doubts.join(" "), /does not know the reason on line 1/, reason);
  }
});

test("a regular shape by name is drawn with its corners, and its lines of symmetry are the kit's", () => {
  for (const [figure, lines] of [[{ shape: "hexagon", symmetry: true }, 6], [{ shape: "pentagon", symmetry: true }, 5], [{ shape: "triangle", symmetry: true }, 3],
    [{ shape: [[0, 0], [6, 0], [6, 4], [0, 4]], symmetry: true }, 2], [{ shape: [[0, 0], [4, 0], [4, 4], [0, 4]], symmetry: true }, 4],
    [{ shape: [[0, 0], [6, 0], [5, 2], [1, 2]], symmetry: true }, 1], [{ shape: [[0, 0], [6, 0], [1, 3]], symmetry: true }, 0], [{ shape: "octagon" }, 0]]) {
    assert.equal(count(draw(figure), "mirror"), lines, JSON.stringify(figure));
  }
  const octagon = draw({ shape: "octagon" }).match(/<polygon[^>]*points="([^"]*)"/);
  assert.equal(octagon[1].trim().split(/\s+/).length, 8);
});

test("a pattern is ringed where the kit finds its unit or its mistake, and on the key where the checked answer says", () => {
  const unit = draw({ pattern: ["star", "heart", "heart", "star", "heart", "heart"], ring: "unit" });
  assert.equal(count(unit, "ring checked"), 1);
  assert.equal(count(draw({ pattern: [1, 2, 3, 1, 2, 3, 1, 3, 3], ring: "mistake" }), "ring checked"), 1);
  // A pattern that asks shows no ring on the worksheet, and the key rings the answer.
  const asked = { pattern: ["red circle", "blue square", "red circle", "blue square", "blue square", "blue square"], ask: "mistake" };
  assert.equal(count(draw(asked), "ring"), 0);
  assert.equal(count(draw(asked, "5"), "ring checked"), 1);
  assert.equal(count(draw({ pattern: ["star", "heart", "star", "heart"], ask: "unit" }, "star, heart"), "ring checked"), 1);
  // A ring the kit cannot place is a note on the picture.
  assert.ok(K.plot.notes({ pattern: ["a", "b", "c", "d"], ring: "unit" }, "The picture").some((note) => /does not repeat/.test(note)));
  assert.ok(K.plot.notes({ pattern: ["a", "b", "a", "b"], ring: "mistake" }, "The picture").some((note) => /nothing out of place/.test(note)));
});

test("an angle known by a number is written in it and is not read as a size", () => {
  const figure = { geometry: [{ point: "A", at: [0, 0] }, { point: "B", at: [6, 4] }, { point: "C", at: [0, 4] }, { point: "O", at: [3, 2] },
    { line: "AB" }, { segment: "OC" }, { angle: "AOC", name: "1" }] };
  assert.deepEqual(K.plot.notes(figure, "The picture"), []);
  assert.ok(K.plot.notes({ geometry: figure.geometry.slice(0, -1).concat([{ angle: "AOC", label: "1" }]) }, "The picture").some((note) => /labelled 1°/.test(note)));
});

const PROOF_PACK = {
  grade: 912, example: false, langs: ["en"], title: { en: "Proofs" },
  problem: [{ id: "v", level: "practice", prove: "∠1 ≅ ∠3", proof: VERTICAL.concat([["∠1 ≅ ∠3", "Definition of congruent angles"]]), proof_show: "statements",
    work: { en: "Write a reason beside each statement." }, text: { en: "Prove that angles 1 and 3 are congruent." },
    hints: { en: ["A.", "B.", "C."] } }]
};

test("a proof is a table: the worksheet shows the column it says, and the key the whole proof", () => {
  const sheet = P.worksheet(PROOF_PACK, "en"), key = P.answerKey(PROOF_PACK, "en");
  assert.ok(sheet.includes('<table class="proof">') && sheet.includes("Statements") && sheet.includes("Reasons"));
  assert.ok(!sheet.includes("Linear pair") && sheet.includes("180"), "the student writes the reasons");
  const reasons = P.worksheet(Object.assign({}, PROOF_PACK, { problem: [Object.assign({}, PROOF_PACK.problem[0], { proof_show: "reasons" })] }), "en");
  assert.ok(reasons.includes("Linear pair") && !reasons.includes("180"), "the student writes the statements");
  const none = P.worksheet(Object.assign({}, PROOF_PACK, { problem: [Object.assign({}, PROOF_PACK.problem[0], { proof_show: "none" })] }), "en");
  assert.ok(!none.includes("Linear pair") && !none.includes("180") && (none.match(/<tr>/g) || []).length === 6);
  assert.ok(key.includes("Linear pair") && key.includes("180") && key.includes("checked that it follows by its reason"));
  assert.ok(!/class="answer-line"/.test(sheet) && !key.includes('class="glance"'), "a proof has no answer line and nothing to glance at");
});

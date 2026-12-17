// A number a pack states in LaTeX, \frac{3}{4} or 8\frac{2}{3}, is the number, to both engines: read in every form,
// held to lowest terms as a plain fraction is, and printed on the key as the number. Each test also holds what the
// rule must still stop.
import {test} from "node:test";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {loadMathEngineWasm, reportToKitResults} from "../../src/math_engine.mjs";
const require = createRequire(import.meta.url);
const K = require("../core.js");
require("../themes.js");
require("../figures.js");
const P = require("../pages.js");
const wasm = await loadMathEngineWasm();

// A problem with its check written for each engine.
const PART = { text: "6 of 8 seats are full. What part is full?", given: { full: 6, seats: 8 }, js: "return F(given.full, given.seats);", dsl: "given.full / given.seats" };
const ROPE = { text: "A rope of 26 feet is cut into 3 equal pieces. How many feet is each?", given: { feet: 26, pieces: 3 }, js: "return F(given.feet, given.pieces);", dsl: "given.feet / given.pieces" };
const PIE = { text: "A pie is cut in 4. Jo eats 2 pieces and Sam eats 3. What part does each eat?", given: { cut: 4, jo: 2, sam: 3 },
  js: "return [F(given.jo, given.cut), F(given.sam, given.cut)];", dsl: "[given.jo / given.cut, given.sam / given.cut]" };
const ROOTS = { text: "Solve 4x^2 - 1 = 0.", given: { e: "4x^2 - 1" }, js: "return P(given.e).roots();", dsl: "solve(P(given.e))" };
const MIDPOINT = { text: "A line joins (0, 2) and (3, 4). What is its midpoint?", given: { a: 0, b: 2, c: 3, d: 4 },
  js: "return Point(F(given.a + given.c, 2), F(given.b + given.d, 2));", dsl: "Point((given.a + given.c) / 2, (given.b + given.d) / 2)" };
const NONE = { text: "What does 1 over x come near as x comes near 0?", js: 'return limit(P(1).div(P("x")), 0);', dsl: 'limit(P(1).div(P("x")), 0)' };
const GROWS = { text: "What does 1 over x squared come near as x comes near 0?", js: 'return limit(P(1).div(P("x").pow(2)), 0);', dsl: 'limit(P(1).div(P("x").pow(2)), 0)' };

// What an engine says of one stated answer: "ok", or its notes.
function says(checker, problem, answer, show_as) {
  const item = { id: "p", text: { en: problem.text }, answer, check: checker === "js" ? problem.js : problem.dsl };
  if (problem.given) { item.given = problem.given; }
  if (show_as) { item.show_as = show_as; }
  const pack = { checker, langs: ["en"], problem: [item] };
  const [result] = checker === "js" ? K.checkPack(pack) : reportToKitResults(wasm.checkPackJson(pack));
  return result.ok ? "ok" : result.notes.join(" ");
}
const LOWEST = /which is not in lowest terms/, IN_LIST = /with a fraction that is not in lowest terms/, TYPESET = /is written in LaTeX\. Add show_as = "math", so the key typesets it\./;
const FORMS = [undefined, "math", "fraction", "decimal"];

for (const checker of ["js", "dsl"]) {
  test(checker + " reads a number written in LaTeX as the number, in every form", () => {
    for (const show_as of FORMS) {
      for (const answer of ["\\frac{3}{4}", "\\dfrac{3}{4}", "\\tfrac{3}{4}", "\\frac{ 3 }{ 4 }", "\\left(\\frac{3}{4}\\right)", "$\\frac{3}{4}$", "+\\frac{3}{4}"]) {
        assert.equal(says(checker, PART, answer, show_as), "ok", answer + " as " + show_as);
      }
    }
    for (const show_as of [undefined, "math", "mixed", "fraction"]) {
      for (const answer of ["8\\frac{2}{3}", "8 \\frac{2}{3}", "8\\tfrac{2}{3}", "\\frac{26}{3}", "-\\left(-8\\frac{2}{3}\\right)"]) {
        assert.equal(says(checker, ROPE, answer, show_as), "ok", answer + " as " + show_as);
      }
    }
    // What only comes to the number is not the number written down, and another number is another number.
    for (const answer of ["\\frac34", "\\frac{1.5}{2}", "\\frac{\\frac{3}{2}}{2}", "\\frac{1}{2} + \\frac{1}{4}", "3 \\times \\frac{1}{4}", "3\\frac{1}{4}", "\\frac{3}{4}.", "\\frac{3}{5}", "-\\frac{3}{4}"]) {
      assert.notEqual(says(checker, PART, answer, "math"), "ok", answer);
    }
    assert.notEqual(says(checker, ROPE, "7\\frac{5}{3}", "math"), "ok");
  });

  test(checker + " holds a fraction in LaTeX to lowest terms as it holds a plain one", () => {
    // Where the key prints the fraction as the pack writes it, a number cannot say that the writing is the answer.
    for (const show_as of [undefined, "math", "fraction"]) {
      for (const answer of ["6/8", "\\frac{6}{8}", "\\dfrac{6}{8}", "\\left(\\frac{6}{8}\\right)", "(6/8)", "\\frac{75}{100}"]) {
        assert.match(says(checker, PART, answer, show_as), LOWEST, answer + " as " + show_as);
      }
    }
    // Asked for as a decimal, the key prints 0.75 whichever way it is written.
    for (const answer of ["6/8", "\\frac{6}{8}"]) { assert.equal(says(checker, PART, answer, "decimal"), "ok", answer); }
    // A mixed number is held where the key prints a mixed number, and a fraction where it prints a fraction.
    for (const [answer, show_as, held] of [["8\\frac{4}{6}", undefined, true], ["8\\frac{4}{6}", "math", true], ["8\\frac{4}{6}", "mixed", true], ["8 4/6", "mixed", true],
      ["\\frac{52}{6}", undefined, true], ["\\frac{52}{6}", "math", true], ["\\frac{52}{6}", "fraction", true], ["52/6", "fraction", true],
      ["8\\frac{4}{6}", "fraction", false], ["8 4/6", "fraction", false], ["\\frac{52}{6}", "mixed", false], ["52/6", "mixed", false]]) {
      if (held) { assert.match(says(checker, ROPE, answer, show_as), LOWEST, answer + " as " + show_as); }
      else { assert.equal(says(checker, ROPE, answer, show_as), "ok", answer + " as " + show_as); }
    }
    // A percent is stated with its sign, however its number is written.
    for (const answer of ["3/4", "0.75", "\\frac{3}{4}", "\\frac{6}{8}"]) { assert.match(says(checker, PART, answer, "percent"), /prints as 75%/, answer); }
    assert.equal(says(checker, PART, "75\\%", "percent"), "ok");
  });

  test(checker + " reads the numbers written in LaTeX in a list, in roots and in a point", () => {
    for (const show_as of FORMS) {
      for (const answer of ["\\frac{1}{2}, \\frac{3}{4}", "\\frac{1}{2},\\frac{3}{4}", "\\dfrac{1}{2}, 0.75", "0.5, \\frac{3}{4}", "1/2,3/4", "0.5,0.75"]) {
        assert.equal(says(checker, PIE, answer, show_as), "ok", answer + " as " + show_as);
      }
    }
    for (const answer of ["\\frac{3}{4}, \\frac{1}{2}", "\\frac{1}{2}, \\frac{3}{4}, 1", "\\frac{1}{2} \\frac{3}{4}", "\\frac{1}{2}"]) {
      assert.notEqual(says(checker, PIE, answer, "math"), "ok", answer);
    }
    for (const show_as of [undefined, "math", "fraction"]) {
      for (const answer of ["\\frac{2}{4}, \\frac{3}{4}", "2/4, 3/4", "1/2, \\frac{6}{8}", "\\frac{1}{2}, 6/8"]) {
        assert.match(says(checker, PIE, answer, show_as), IN_LIST, answer + " as " + show_as);
      }
    }
    assert.equal(says(checker, PIE, "2/4, \\frac{6}{8}", "decimal"), "ok");
    // Two roots in either order, and stated as one with ±.
    for (const answer of ["-\\frac{1}{2}, \\frac{1}{2}", "\\frac{1}{2}, -\\frac{1}{2}", "\\pm\\frac{1}{2}", "\\pm \\frac{1}{2}", "±\\frac{1}{2}", "-0.5, \\frac{1}{2}"]) {
      assert.equal(says(checker, ROOTS, answer, "math"), "ok", answer);
    }
    assert.match(says(checker, ROOTS, "-\\frac{2}{4}, \\frac{1}{2}", "math"), IN_LIST);
    assert.equal(says(checker, ROOTS, "-\\frac{1}{2}, \\frac{1}{2}"), "ok");
    for (const answer of ["\\frac{1}{2}", "-\\frac{1}{2}, \\frac{1}{2}, 0", "\\pm\\frac{1}{3}"]) { assert.notEqual(says(checker, ROOTS, answer, "math"), "ok", answer); }
    for (const answer of ["(\\frac{3}{2}, 3)", "(1\\frac{1}{2}, 3)", "(\\dfrac{3}{2}, 3)", "\\left(\\frac{3}{2}, 3\\right)", "(\\frac{3}{2},3)", "(3/2, 3)", "(1.5, 3)"]) {
      assert.equal(says(checker, MIDPOINT, answer, "math"), "ok", answer);
    }
    for (const answer of ["(3, \\frac{3}{2})", "(\\frac{3}{2}, 4)", "(\\frac{3}{2})"]) { assert.notEqual(says(checker, MIDPOINT, answer, "math"), "ok", answer); }
  });

  test(checker + " has any other answer in LaTeX typeset, since the key would print its code", () => {
    // A number and a list of numbers are printed from their values, so they need nothing.
    assert.equal(says(checker, PART, "\\frac{3}{4}"), "ok");
    assert.equal(says(checker, PIE, "\\frac{1}{2}, \\frac{3}{4}"), "ok");
    for (const [problem, answer] of [[ROOTS, "\\pm\\frac{1}{2}"], [ROOTS, "\\pm 1/2"], [MIDPOINT, "(\\frac{3}{2}, 3)"], [MIDPOINT, "(1\\frac{1}{2}, 3)"],
      [NONE, "\\text{does not exist}"], [GROWS, "\\infty"], [GROWS, "\\text{infinity}"]]) {
      assert.match(says(checker, problem, answer), TYPESET, answer);
      assert.equal(says(checker, problem, answer, "math"), "ok", answer);
    }
    for (const [problem, answer] of [[ROOTS, "±1/2"], [MIDPOINT, "(3/2, 3)"], [NONE, "does not exist"], [GROWS, "∞"], [GROWS, "infinity"]]) {
      assert.equal(says(checker, problem, answer), "ok", answer);
    }
  });

  test(checker + " reads a limit that is no number in words, and wrapped as words", () => {
    for (const answer of ["\\text{does not exist}", "\\text{Does not exist.}", "\\text{ does not exist }", "\\text{does  not exist}", "\\text{DNE}", "\\text{no existe}", "does not exist.", "DNE"]) {
      assert.equal(says(checker, NONE, answer, "math"), "ok", answer);
    }
    for (const answer of ["\\textbf{does not exist}", "\\mathrm{does not exist}", "\\text{undefined}", "does not exist..", "\\infty", "0"]) {
      assert.notEqual(says(checker, NONE, answer, "math"), "ok", answer);
    }
    for (const answer of ["\\infty", "+\\infty", "\\text{infinity}", "\\text{Infinity}", "\\mathrm{inf}", "$\\infty$", "+ \\infty", "∞", "infinity"]) {
      assert.equal(says(checker, GROWS, answer, "math"), "ok", answer);
    }
    for (const answer of ["-\\infty", "\\textbf{infinity}", "\\infty.", "\\text{does not exist}"]) {
      assert.notEqual(says(checker, GROWS, answer, "math"), "ok", answer);
    }
  });
}

test("the key prints a number written in LaTeX as the number, in the form asked for or the form it is written in", () => {
  const prints = (answer, show_as) => P.answerValue({ answer, ...(show_as ? { show_as } : {}) });
  const typeset = (source, plain) => '<span class="tex" data-tex="' + source + '">' + plain + "</span>";
  assert.equal(prints("\\frac{3}{4}"), typeset("\\frac{3}{4}", "3/4"));
  assert.equal(prints("\\dfrac{3}{4}"), typeset("\\frac{3}{4}", "3/4"));
  assert.equal(prints("\\frac{3}{4}", "fraction"), typeset("\\frac{3}{4}", "3/4"));
  assert.equal(prints("\\frac{3}{4}", "decimal"), "0.75");
  assert.equal(prints("\\frac{6}{8}", "decimal"), "0.75");
  assert.equal(prints("8\\frac{2}{3}"), typeset("8\\frac{2}{3}", "8 2/3"));
  assert.equal(prints("\\frac{26}{3}", "mixed"), typeset("8\\frac{2}{3}", "8 2/3"));
  assert.equal(prints("8\\frac{2}{3}", "fraction"), typeset("\\frac{26}{3}", "26/3"));
  assert.equal(prints("-\\frac{1}{2}"), typeset("-\\frac{1}{2}", "-1/2"));
  assert.equal(prints("{7}"), "7");
  // A list is printed item by item, with or without room after its commas.
  assert.equal(prints("\\frac{1}{2}, \\frac{3}{4}"), typeset("\\frac{1}{2}, \\frac{3}{4}", "1/2, 3/4"));
  assert.equal(prints("\\frac{1}{2},\\frac{3}{4}"), typeset("\\frac{1}{2}, \\frac{3}{4}", "1/2, 3/4"));
  assert.equal(prints("\\frac{1}{2}, 0.75"), typeset("\\frac{1}{2}, 0.75", "1/2, 0.75"));
  assert.equal(prints("\\frac{1}{2}, \\frac{3}{4}", "decimal"), "0.5, 0.75");
  // Where the answer is math it is typeset as it stands, and read in plain words as the mixed number it is.
  assert.equal(prints("8\\frac{2}{3}", "math"), typeset("8\\frac{2}{3}", "8 2/3"));
  assert.equal(prints("\\frac{26}{3}", "math"), typeset("\\frac{26}{3}", "26/3"));
  assert.equal(K.plainMath("-2\\frac{1}{2}"), "-2 1/2");
  assert.equal(K.plainMath("(1\\frac{1}{2}, 3)"), "(1 1/2, 3)");
  assert.equal(K.plainMath("\\frac{8\\pi}{3} - 4\\sqrt{3}"), "8π/3 - 4√3");
  // What is no number is still printed as it is written: 6/12 as text is a date, and a word is a word.
  assert.equal(prints("6/12", "text"), "6/12");
  assert.equal(prints("does not exist"), "does not exist");
});

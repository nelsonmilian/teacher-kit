// The guide to the kit's math language, reference/math-engine.md, is what teaches an assistant to write checks for the
// Rust engine. Every example in it is run here, so it cannot say a thing the engine does not do:
//   - each line of a ```check block gives what it says after "# gives", or is refused for what it says after "# refused:";
//   - each ```toml block of items is checked whole by check_answers.mjs, with every answer confirmed and nothing to look at;
//   - each row of the table under "From a JavaScript check" is read the same as it is written here, or is told what to write;
//   - each message in the table under "What a message means" is one the engine really says.
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadMathEngineWasm, tried, tryExpr } from "../../src/math_engine.mjs";

const root = fileURLToPath(new URL("../..", import.meta.url));
const guide = readFileSync(join(root, "reference", "math-engine.md"), "utf8");
const kit = await loadMathEngineWasm();

const fenced = (tag) => [...guide.matchAll(new RegExp("```" + tag + "\\n([\\s\\S]*?)```", "g"))].map((found) => found[1]);
// The rows of the table under a heading, each as its cells with the code marks taken off.
function rows(heading) {
  const section = guide.split("## " + heading)[1].split("\n## ")[0];
  return section.split("\n").filter((line) => line.startsWith("| `"))
    .map((line) => line.slice(1, -1).split(" | ").map((cell) => cell.trim().replace(/^`|`$/g, "")));
}

test("every line of the guide's check blocks gives what the guide says, or is refused for the reason it gives", () => {
  const lines = fenced("check").flatMap((block) => block.split("\n")).filter((line) => line.trim());
  assert.ok(lines.length > 80, `the guide has ${lines.length} example lines`);
  for (const line of lines) {
    const said = line.match(/^(.*?)\s+# (gives|refused:) (.*)$/);
    assert.ok(said, `"${line}" says neither what it gives nor why it is refused`);
    const [, code, verb, what] = said, out = kit.evalDsl(code);
    if (verb === "gives") assert.equal(out.ok ? out.formatted : "refused: " + out.error, what, code);
    else assert.ok(!out.ok && out.error.includes(what), `${code} is to be refused for "${what}", and ${out.ok ? "gives " + out.formatted : "is refused for " + out.error}`);
  }
});

test("the guide's worked items are confirmed whole by the checker, with nothing left to look at", () => {
  const blocks = fenced("toml").filter((block) => block.includes("[[item]]"));
  assert.equal(blocks.length, 4);
  assert.match(blocks[3], /operation = "isolate"/);
  const folder = mkdtempSync(join(tmpdir(), "math-engine-"));
  let items = 0;
  for (const [at, block] of blocks.entries()) {
    assert.ok(block.startsWith('checker = "dsl"'), "a worked block names its engine");
    const file = join(folder, `items${at}.toml`);
    writeFileSync(file, block);
    let out;
    try {
      out = execFileSync("node", [join(root, "src", "check_answers.mjs"), "--items", file], { encoding: "utf8" });
    } catch (error) {
      assert.fail(`block ${at + 1} of the guide's worked items is not confirmed:\n${error.stdout}`);
    }
    const count = block.split("[[item]]").length - 1;
    assert.match(out, new RegExp(`${count} of ${count} answers confirmed\\.\\n$`));
    assert.doesNotMatch(out, /FAIL|look /);
    items += count;
  }
  assert.ok(items >= 28, `the guide works ${items} items`);
});

test("a file's run prints what a trap gives, what a check keeps and what it takes as known, as the guide says of moving a file", () => {
  assert.match(guide, /the same `the gap gives`, the same `keeps` and the same `takes as known`/);
  const [first, , third] = fenced("toml").filter((block) => block.includes("[[item]]"));
  const folder = mkdtempSync(join(tmpdir(), "math-engine-lines-"));
  const run = (block) => {
    const file = join(folder, "items.toml");
    writeFileSync(file, block);
    return execFileSync("node", [join(root, "src", "check_answers.mjs"), "--items", file], { encoding: "utf8" });
  };
  assert.match(run(first), /  ok    muffins   \(the gap gives 5\)\n        keeps baked = 24\n/);
  // What a trap gives is written like the stated answer, 110° beside 70°, and a fact taken as known is named.
  assert.match(run(third), /  ok    third-angle   \(the gap gives 110°\)\n        takes as known: 180 \(degrees in a triangle\)\n/);
});

test("each row of the guide's table from JavaScript is read the same, or is told what to write", () => {
  const table = rows("From a JavaScript check");
  assert.ok(table.length >= 22, `the table has ${table.length} rows`);
  for (const [js, dsl] of table) {
    const right = kit.evalDsl(dsl);
    assert.ok(right.ok, `${dsl}: ${right.error}`);
    // The JavaScript column, handed to this engine as it stands, gives the same value, or is told what to write.
    const asIs = kit.evalDsl(js);
    if (asIs.ok) assert.equal(asIs.formatted, right.formatted, `${js}  and  ${dsl}`);
    else assert.match(asIs.error, /JavaScript|unknown function|unknown identifier|Expected|called with/, js);
  }
});

test("the JavaScript writing the guide says is read here as it stands is read", () => {
  assert.match(guide, /`F\(3, 4\)\.add\(F\(1, 6\)\)` and the other methods on a number, a `;` at the end of a line, a `\/\/` comment and `list\.length`/);
  for (const [code, gives] of [["F(3, 4).add(F(1, 6))", "11/12"], ["F(3, 4).div(F(1, 2)).mul(5)", "15/2"], ["F(2, 3).pow(3)", "8/27"], ["F(7, 2).gt(3)", "true"],
      ["let total = 3; let more = total + 1; more", "4"], ["3 + 4 // seven", "7"], ["[9, 72, 105].length", "3"]]) {
    const out = kit.evalDsl(code);
    assert.equal(out.ok ? out.formatted : "refused: " + out.error, gives, code);
  }
});

test("the guide's words on what changes in more than writing hold", () => {
  assert.equal(kit.evalDsl("sin(30)").formatted, kit.evalDsl("sin(degrees(30))").formatted);
  assert.equal(kit.evalDsl("sin(30)").formatted, "1/2");
  assert.equal(kit.evalDsl("primes(20)").formatted, "2, 2, 5");
  assert.equal(kit.evalDsl("primePowers(20)").formatted, "2^{2} × 5");
  assert.equal(kit.evalDsl("root(P(\"x\") ^ 2)").formatted, "|x|");
});

test("each message the guide explains is one the engine says", () => {
  const said = rows("What a message means").map(([message]) => message);
  assert.ok(said.length >= 24);
  // What brings each message out: one line for the engine, or an item for the checker.
  const lines = {
    "this reads as JavaScript": "return 4 * 6;",
    "Math is JavaScript's": "Math.pow(2, 10)",
    "two things stand side by side": "2 (3 + 4)",
    "works something out and does nothing with it": "10\n- 4\n3",
    "unknown identifier 'x'": "x + 1",
    "unknown function": "foo(3)",
    "a second value. Give each value its own name": "let a = 3\nlet a = 4\na",
    "has nothing in front of it": "let total = 10\n  + 4\ntotal",
    "stands where a value is expected": "2 * (3 + )",
    "Name a single variable": 'sigma(P("k"), "kk", 1, 4)',
    "Solve for a single letter": 'Equation(P("2x + 3y"), 11).solvedFor("xy")',
    "cannot multiply pi_expr and quantity": 'PI * qty(4, "cm")',
    "expected Else": 'if 3 > 2 { "yes" }',
    "cannot add incompatible units": 'qty(3, "ft") + qty(2, "sq ft")',
    "Select a field from this result": 'maximum(P("-x^2 + 4x"), 0, 5)',
    "An estimate needs explicit rounding": "normal().below(1.96)",
  };
  const muffins = 'text = "A tray holds {given.rows} rows of {given.each} muffins. How many muffins?"\ngiven = { rows = 4, each = 6 }\n';
  const items = {
    "sq ft and ft measure different things": 'text = "A rug is {given.l} ft long and {given.w} ft wide. What is its area?"\ngiven = { l = 5, w = 3 }\nanswer = "15"\nunit = { en = "ft" }\ncheck = \'qty(given.l, "ft") * qty(given.w, "ft")\'\n',
    "check gives true or false": 'text = "Is {given.a} greater than {given.b}?"\ngiven = { a = 5, b = 3 }\nanswer = "yes"\ncheck = "given.a > given.b"\n',
    "only writes the answer down": muffins + 'answer = "24"\ncheck = "24"\n',
    "uses 7, which the problem does not state": muffins + 'answer = "31"\ncheck = "given.rows * given.each + 7"\n',
    "gives each, and no check reads it": muffins + 'answer = "4"\ncheck = "given.rows * 1"\n',
    "which is not in lowest terms": 'text = "What is {given.a} + {given.b}?"\ngiven = { a = "1/4", b = "2/4" }\nanswer = "6/8"\ncheck = "given.a + given.b"\n',
    "states 26 but check gives 24": muffins + 'answer = "26"\ncheck = "given.rows * given.each"\n',
    "states 4 but check gives x = 4": 'text = "Solve \\\\({given.left} = {given.right}\\\\)."\ngiven = { left = "2x + 3", right = 11 }\nanswer = "4"\ncheck = \'Equation(P(given.left), given.right).solvedFor("x")\'\n',
  };
  assert.deepEqual(said.filter((message) => !(message in lines) && !(message in items)), [], "a message the guide explains is not tried here");
  for (const [message, code] of Object.entries(lines)) {
    assert.ok(said.includes(message), `the guide no longer explains "${message}"`);
    const line = tried(kit.evalDsl(code));
    assert.ok(line.startsWith("refused: ") && line.includes(message), `${JSON.stringify(code)} is to say "${message}", and says: ${line}`);
  }
  const folder = mkdtempSync(join(tmpdir(), "rust-messages-")), file = join(folder, "items.toml");
  const names = Object.keys(items);
  writeFileSync(file, 'checker = "dsl"\n\n' + names.map((message, at) => `[[item]]\nid = "m${at}"\n${items[message]}`).join("\n"));
  let out = "";
  try { execFileSync("node", [join(root, "src", "check_answers.mjs"), "--items", file], { encoding: "utf8" }); } catch (error) { out = error.stdout; }
  for (const [at, message] of names.entries()) {
    assert.ok(said.includes(message), `the guide no longer explains "${message}"`);
    const mine = out.split(new RegExp(`\\n  (?:FAIL|look|ok  )  m${at}\\n`))[1]?.split(/\n  (?:FAIL|look|ok  )  m/)[0] || "";
    assert.ok(mine.includes(message), `item ${at} is to say "${message}", and the checker says:\n${mine || out}`);
  }
});

test("try says a check in a line or two", () => {
  assert.equal(tried(kit.evalDsl("solve(P(1, -5, 6))")), "set: 2, 3");
  assert.equal(tried(kit.evalDsl("given.top / 4", { given: { top: 3 } })), "rational: 3/4   (LaTeX: \\frac{3}{4})");
  assert.equal(tried(kit.evalDsl('keep("half", 10 / 2)\n10 / 2 + 1')), "rational: 6\nkeeps half = 5");
  assert.equal(tried(kit.evalDsl('qty(3, "ft") + qty(2, "sq ft")')), "refused: cannot add incompatible units 'ft' and 'sq ft'");
  // The three lines the guide shows under "Try a line" print what it says they print.
  const shown = guide.split("## Try a line")[1].split("```sh\n")[1].split("```")[0].trim().split("\n");
  assert.equal(shown.length, 3);
  for (const line of shown) {
    const [, code, opts, prints] = line.match(/^node math_engine\.mjs try '([^']*)'(?: '([^']*)')?\s+# (.*)$/);
    assert.equal(tried(kit.evalDsl(code, opts ? JSON.parse(opts) : {})), prints, code);
  }
});

test("try surfaces hidden exclusions, derivative domain guards, and nested lists", () => {
  const hole = tried(kit.evalDsl('P("x^2-1")/P("x-1")'));
  assert.match(hole, /x \+ 1/);
  assert.match(hole, /x ≠ 1/);

  const param = tried(kit.evalDsl('Equation(P("a*x"),0).solvedFor("x")'));
  assert.match(param, /x = 0/);
  assert.match(param, /a ≠ 0/);
  assert.match(param, /every real x/);

  const denomParam = tried(kit.evalDsl('Equation(P("x")/P("a"),0).solvedFor("x")'));
  assert.match(denomParam, /x = 0/);
  assert.match(denomParam, /a ≠ 0/);
  assert.doesNotMatch(denomParam, /every real x/);

  const lnDeriv = tried(kit.evalDsl('ln(P("x")).derivative()'));
  assert.match(lnDeriv, /\\frac\{1\}\{x\}/);
  assert.match(lnDeriv, /x > 0/);

  assert.equal(tried(kit.evalDsl("[[1, 2], [3, 4]]")), "list: [[1, 2], [3, 4]]");
  assert.equal(tried(kit.evalDsl("[[], [10], []]")), "list: [[], [10], []]");
  assert.equal(tried(kit.evalDsl("[1, 2, 3, 4]")), "list: 1, 2, 3, 4");
});

test("try refuses // with floor(7/2) while authored checks keep // comments and confirm ln derivative", () => {
  const r1 = tryExpr(kit, "7 // 2");
  assert.equal(r1.ok, false);
  assert.match(r1.error, /floor\(7\/2\)/);

  const r2 = tryExpr(kit, "let n = 7\nn // 2");
  assert.equal(r2.ok, false);
  assert.match(r2.error, /floor\(n\/2\)/);
  assert.doesNotMatch(r2.error, /floor\(7\/2\)/);

  const r3 = tryExpr(kit, "(1 + 2) // (3 + 4)");
  assert.equal(r3.ok, false);
  assert.match(r3.error, /floor\(a\/b\)/);

  const algRat = tried(kit.evalDsl('(PI * P("x")^2 - PI) / (P("x") - 1)'));
  assert.match(algRat, /x ≠ 1/);

  const algIrr = tried(kit.evalDsl('(PI * P("x")^2 - 2 * PI) / (P("x") - sqrt(2))'));
  assert.match(algIrr, /x ≠ √2/);

  assert.equal(tried(tryExpr(kit, "# 7 // 2\n7 / 2")), "rational: 7/2   (LaTeX: \\frac{7}{2})");
  assert.equal(tried(tryExpr(kit, '"a // b"')), "text: a // b");

  let cliErr = null;
  try {
    execFileSync("node", [join(root, "src", "math_engine.mjs"), "try", "7 // 2"], { encoding: "utf8" });
  } catch (err) {
    cliErr = err;
  }
  assert.ok(cliErr, "node src/math_engine.mjs try '7 // 2' must exit non-zero");
  assert.equal(cliErr.status, 1);
  assert.match(cliErr.stdout, /^refused:.*floor\(7\/2\)/);

  for (const src of ["3 + 4 // 2 apples", "3 + 4 // (note)"]) {
    const out = kit.evalDsl(src);
    assert.equal(out.ok, true, src);
    assert.equal(out.formatted, "7", src);
  }

  const packReport = kit.checkPackJson(JSON.stringify({
    checker: "dsl",
    langs: ["en"],
    default_lang: "en",
    problem: [{
      id: "ln-deriv",
      text: { en: "Differentiate \\(\\ln(x)\\)." },
      answer: { en: "\\frac{1}{x}" },
      show_as: "math",
      check: 'ln(P("x")).derivative()',
    }],
  }));
  assert.equal(packReport.ok, true, JSON.stringify(packReport));
});

test("abs(x^2) derivative at 0 is 0 while abs(x) refuses, and P(\"pi\") clarifies P(\"p*i\")", () => {
  const absSq = kit.evalDsl('abs(P("x")^2).derivative().at(0)');
  assert.equal(absSq.ok, true, absSq.error);
  assert.equal(absSq.formatted, "0");

  const absLin = kit.evalDsl('abs(P("x")).derivative().at(0)');
  assert.equal(absLin.ok, false);

  const piErr = kit.evalDsl('P("pi")');
  assert.equal(piErr.ok, false);
  assert.match(piErr.error, /PI \* P\("r"\) \^ 2/);
  assert.match(piErr.error, /P\("p\*i"\) is p times i/);

  const pTimesI = kit.evalDsl('P("p*i")');
  assert.equal(pTimesI.ok, true, pTimesI.error);
  assert.equal(pTimesI.formatted, "ip");
});

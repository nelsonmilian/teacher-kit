// Run the checked-in Rust/WASM binary. Inputs are DSL strings, never JavaScript.
import { readFileSync } from "node:fs";
import { loadKitWasm, reportToKitResults } from "../../src/kit_check.mjs";
import Core from "../../web/core.js";

const kit = await loadKitWasm();

function item(problem, responses = []) {
  const p = { id: "audit", form: "direct", ...problem };
  const pack = { langs: ["en"], checker: "dsl", problem: [p] };
  const report = kit.checkPackJson(pack);
  const results = JSON.parse(JSON.stringify(reportToKitResults(report, pack)));
  const drawn = Core.drawnChecks(pack, results);
  return {
    rust: report.ok,
    errors: [...report.schema_errors, ...report.results.flatMap(r => r.errors)],
    doubts: report.results.flatMap(r => r.doubts),
    drawing: drawn,
    grades: Object.fromEntries(responses.map(s => [s, Core.gradeTyped(p, s, {
      language: "en", sourceLanguage: "en", result: results[0],
    })])),
  };
}

function teaching() {
  const question = { en: "Solve \\(3x + 2 = 5\\). Give x alone." };
  const eq = {
    text: question, check: 'Equation(P("3x+2"),5).solvedFor("x")', show_as: "math", answer: "x = 1",
  };
  const tree = {
    given: { a: 3, b: 2, c: 5 },
    text: { en: "Solve {math}. Give the value of x." },
    math: {
      operation: "solve", variable: "x", domain: "real",
      statement: ["Equal", ["Add", ["Multiply", ["Given", "a"], "x"], ["Given", "b"]], ["Given", "c"]],
    },
    answer: "1", check: 'solve(given.a * P("x") + given.b - given.c)',
  };
  const given = ["3x+2=5", "Given"];
  const correct = ["3x=3", "Subtraction by 2"];
  const wrong = ["3x=3", "Subtraction by 99"];
  const done = ["x=1", "Division by 3"];
  const proof = rows => kit.verifyProof(rows.map(([statement, reason]) => ({ statement, reason })));
  const prove = rows => item({ text: question, proof: rows, prove: "x=1" });
  const graph = (direction, edge, at = -4) => item({
    text: { en: "Solve -3x <= 12 and graph the result." }, answer: "x >= -4", show_as: "math",
    check: 'solve_ineq(P("-3x"),12,"<=")', figure: { line: [-6, 6] },
    key_figure: { line: [-6, 6], shade: [[at, direction, edge]] },
  }, ["x >= -4", "[-4,∞)", "-3x <= 12", "x > -4", "x <= -4"]);
  return {
    correct: item(eq, ["x = 1", "1 = x", "2x = 2", "3x + 2 = 5", "x = 3", "1"]),
    unsolvedKey: item({ ...eq, answer: "3x + 2 = 5" }),
    wrongKey: item({ ...eq, answer: "x = 7/3" }),
    changedSignAndKey: item({ ...eq, answer: "x = 7/3", check: 'Equation(P("3x-2"),5).solvedFor("x")' }),
    anchored: item(tree, ["1", "3x+2=5", "7/3"]),
    anchoredChangedSignAndKey: item({ ...tree, answer: "7/3", check: 'solve(given.a * P("x") - given.b - given.c)' }),
    wrongProse: item({ ...eq, solution: { en: ["Add 2 to both sides to get 3x = 3.", "Divide by 3 to get {}."] } }),
    proof: {
      valid: proof([given, correct, done]),
      badLine: proof([given, ["3x=7", "Subtraction by 2"], done]),
      badSubtrahend: proof([given, wrong, done]),
      badDivisor: proof([given, correct, ["x=1", "Division by 6"]]),
      unfinished: proof([given]),
      inequality: proof([["-3x<=12", "Given"], ["x>=-4", "Division by -3"]]),
    },
    packProof: {
      valid: prove([given, correct, done]), badSubtrahend: prove([given, wrong, done]),
      unfinished: prove([given]), unrelatedPremise: prove([["2x=2", "Given"], ["x=1", "Division by 2"]]),
    },
    graph: {
      correct: graph("right", "closed"), wrongRay: graph("left", "closed"),
      wrongEndpoint: graph("right", "open"), wrongLocation: graph("right", "closed", -3),
    },
    limits: Object.fromEntries([
      "3x+2=5", eq.check, 'Equation(P("x^2"),4).solvedFor("x")', 'solve(P("x^2-4"))',
      'Equation(P("2x+1"),P("2x+1")).solvedFor("x")', 'Equation(P("2x+1"),P("2x+2")).solvedFor("x")',
      'solve(P("0x"))', 'solve(P("0x+1"))', 'solve_ineq(P("0x"),3,"<")', 'solve_ineq(P("0x"),3,">")',
      'Inequality(P("x/0"),">",1).solvedFor("x")',
    ].map(code => [code, kit.evalDsl(code)])),
  };
}

if (process.argv[2] === "--teaching") {
  console.log(JSON.stringify(teaching(), null, 2));
} else if (process.argv[2] === "--linear") {
  const requests = JSON.parse(readFileSync(0, "utf8"));
  process.stdout.write(JSON.stringify(requests.map(({statement, steps}) => {
    const result = kit.solveLinear(statement);
    if (!result.ok) return result;
    const d = result.derivation;
    const replay = kit.verifyLinear(statement, d);
    if (!replay.ok) return replay;
    if (steps) {
      const proposed = kit.verifyLinear(statement, {...d, steps});
      if (!proposed.ok) return proposed;
    }
    return result;
  })));
} else if (process.argv[2] === "--items") {
  const items = JSON.parse(readFileSync(0, "utf8"));
  process.stdout.write(JSON.stringify(items.map(({ problem, responses }) => item(problem, responses))));
} else {
  const codes = JSON.parse(readFileSync(0, "utf8"));
  const out = codes.map(code => {
    const result = typeof code === "string" ? kit.evalDsl(code) : kit.evalDsl(code.dsl, { given: code.given });
    return result.ok ? result.value : { error: result.error };
  });
  process.stdout.write(JSON.stringify(out));
}

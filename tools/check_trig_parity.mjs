// Exercise the entire special-angle grid in both checkers. This is a slow
// numerical cross-check. The exact identities live in the regular test suites.
// Run node tools/check_trig_parity.mjs. Add --keys to read the exact
// outputs of each engine in the other, which takes several minutes.
import { createRequire } from "node:module";
import { loadMathEngineWasm, reportToKitResults } from "../src/math_engine.mjs";

const Core = createRequire(import.meta.url)("../web/core.js");
const wasm = await loadMathEngineWasm();
const keys = process.argv.includes("--keys");
const reference = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan,
  sec: x => 1 / Math.cos(x), csc: x => 1 / Math.sin(x), cot: x => 1 / Math.tan(x),
};

function number(text) {
  const [numerator, denominator = 1] = String(text).split("/").map(Number);
  return numerator / denominator;
}

let checked = 0, failed = 0;
for (let tick = 0; tick < 480; tick++) {
  const degrees = tick * 3 / 4;
  for (const [name, compute] of Object.entries(reference)) {
    const check = name + "(" + degrees + ")";
    const rust = wasm.evalDsl("round(" + check + ", 8)");
    const js = Core.runCheck("return rounded(" + name + "(degrees(" + degrees + ")), 0.00000001);");
    const pole = (["tan", "sec"].includes(name) && tick % 240 === 120) ||
      (["cot", "csc"].includes(name) && tick % 240 === 0);
    const expected = pole ? "undefined" : compute(degrees * Math.PI / 180);
    const a = number(rust.formatted), b = number(js.value);
    // Allow half a unit in the last rounded place and 1e-13 for Math's
    // conversion to radians. JS and Rust must agree on the rounded number.
    const ok = pole
      ? !rust.ok && /is undefined/.test(rust.error) && /has no value/.test(js.error)
      : rust.ok && !js.error && a === b && Math.abs(a - expected) <= 5.0001e-9;
    checked++;
    if (!ok && ++failed <= 20) {
      console.error(check, { expected, rust: rust.error || a, js: js.error || b });
    }
    if (keys && !pole) {
      const exact = wasm.evalDsl(check);
      const page = Core.runCheck("return " + name + "(degrees(" + degrees + "));");
      const answer = page.error ? "" : Core.show(page.value);
      const item = { id: "angle", text: { en: "Evaluate." }, check, answer, show_as: "math" };
      const report = wasm.checkPackJson({ checker: "dsl", langs: ["en"], problem: [item] });
      const accepted = reportToKitResults(report)[0]?.ok;
      const plain = exact.ok && !page.error && Core.same(exact.formatted, page.value, "math");
      const latex = exact.ok && !page.error && Core.same(exact.latex, page.value, "math");
      checked++;
      if (!(accepted && plain && latex) && ++failed <= 20) {
        console.error(check, { accepted, plain, latex, error: exact.error || page.error });
      }
    }
  }

  // The principal branches follow from quadrant symmetry. Compare them
  // exactly in the DSL, including the two undefined tangents.
  const angle = degrees > 180 ? degrees - 360 : degrees;
  const principal = {
    sin: angle > 90 ? 180 - angle : angle < -90 ? -180 - angle : angle,
    cos: Math.abs(angle),
    tan: angle > 90 ? angle - 180 : angle < -90 ? angle + 180 : angle,
  };
  for (const [name, expected] of Object.entries(principal)) {
    const check = "in_degrees(a" + name + "(" + name + "(" + degrees + ")))";
    const rust = wasm.evalDsl(check + " == " + expected);
    const pole = name === "tan" && Math.abs(angle) === 90;
    const ok = pole ? !rust.ok && /is undefined/.test(rust.error) : rust.ok && rust.value.value === true;
    checked++;
    if (!ok && ++failed <= 20) {
      console.error(check, { expected: pole ? "undefined" : expected, rust: rust.error || rust.formatted });
    }
  }
  if (keys && tick % 120 === 119) console.log("Completed", tick + 1, "angles.", failed, "failures.");
}
console.log(checked - failed, "of", checked, "special-angle checks passed.");
if (failed) process.exitCode = 1;

// Shared Node test setup for web/test/*.test.mjs: loads the shipped WASM math engine and build-time core once.
import { createRequire } from "node:module";
import { loadMathEngineWasm, reportToKitResults } from "../../src/math_engine.mjs";

const require = createRequire(import.meta.url);
export const K = require("../core.js");
export const wasm = await loadMathEngineWasm();
globalThis.KitUnitTrig = (deg) => wasm.exactUnitTrig(deg);
globalThis.KitPlot = (req) => wasm.plotValue(req);

export function checkPack(pack) {
  return reportToKitResults(wasm.checkPackJson(JSON.stringify(pack)));
}

export function checkDrawn(pack) {
  const results = checkPack(pack);
  return K.withDrawn(results, K.drawnChecks(pack, results));
}

export function said(result) {
  return !result.ok ? result.notes.join(" ") : result.doubts.length ? "look: " + result.doubts.join(" ") : "ok";
}

export function evalValue(code, figure, given) {
  const out = wasm.evalDsl(code, { ...(figure ? { figure } : {}), ...(given ? { given } : {}) });
  return out.ok ? out.formatted : "ERROR " + out.error;
}

export function runDrawnProblem(problem) {
  const pack = {
    checker: "dsl",
    langs: ["en"],
    problem: [{ id: "p", level: "practice", ...problem, text: typeof problem.text === "string" ? { en: problem.text } : problem.text }],
  };
  return said(checkDrawn(pack)[0]);
}

export const svgAttrs = (tag) => Object.fromEntries([...tag.matchAll(/([\w-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
export const svgAll = (html, name, css) =>
  [...html.matchAll(new RegExp("<" + name + "\\b[^>]*>", "g"))]
    .map((m) => svgAttrs(m[0]))
    .filter((a) => css.split(" ").every((word) => (a.class || "").split(" ").includes(word)));
export const svgTexts = (html) => [...html.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]);

export { reportToKitResults };

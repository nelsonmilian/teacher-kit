// The page's runner of the answer checks, web/checks.js: a worker that runs code, a worker that may not and so
// interprets, and the page itself where there is no worker. Here a worker is a thread of Node that is handed what a
// browser's worker is handed, so the runner's own turns can be tested without a browser.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { Worker as Thread } from "node:worker_threads";
const require = createRequire(import.meta.url);
const K = require("../core.js");
const Sval = require("../sval.min.js");
const page = require("../checks.js");
const Checks = page.KitChecks;
const CORE = readFileSync(new URL("../core.js", import.meta.url), "utf8"), INTERPRETER = readFileSync(new URL("../sval.min.js", import.meta.url), "utf8");

// What the page hands a worker, by the address the page made for it.
const blobs = new Map();
class FakeBlob { constructor(parts) { this.text = parts.join(""); } }
const madeFor = (blob) => { const address = "blob:test-" + blobs.size; blobs.set(address, blob.text); return address; };
// A browser's worker: its code has no module or require, and what it posts reaches the page. mayRunCode false is a
// viewer that forbids eval, where making a function from text throws.
function workerLike(mayRunCode, started) {
  return class {
    constructor(address) {
      if (started) { started(); }
      const before = 'const { parentPort } = require("node:worker_threads"); globalThis.self = globalThis; globalThis.postMessage = (m) => parentPort.postMessage(m);\n' +
        'parentPort.on("message", (data) => { if (typeof onmessage === "function") { onmessage({ data }); } });\n' +
        (mayRunCode ? "" : 'globalThis.Function = function () { throw new EvalError("This viewer forbids eval."); };\n');
      this.thread = new Thread(before + "(function (module, exports, require, define) {\n" + blobs.get(address) + "\n}).call(globalThis);", { eval: true });
      this.thread.on("message", (data) => { if (this.onmessage) { this.onmessage({ data }); } });
      this.thread.on("error", (error) => { if (this.onerror) { this.onerror(error); } });
    }
    postMessage(message) { this.thread.postMessage(message); }
    terminate() { this.thread.terminate(); }
  };
}
// Run a pack through the page's runner with that kind of worker, or with none.
async function ran(pack, Worker, interpreter = INTERPRETER) {
  const was = { Worker: globalThis.Worker, Blob: globalThis.Blob, make: URL.createObjectURL };
  Object.assign(globalThis, { Worker, Blob: FakeBlob });
  URL.createObjectURL = madeFor;
  try { return await Checks.run(pack, CORE, interpreter); }
  finally { Object.assign(globalThis, { Worker: was.Worker, Blob: was.Blob }); URL.createObjectURL = was.make; }
}
function said(result) { return !result.ok ? result.notes.join(" ") : (result.doubts || []).length ? "look: " + result.doubts.join(" ") : "ok"; }
const problem = (id, check, answer = "5") => ({ id, level: "practice", text: { en: "What is 2 + 3? Count on from 2, with 1 each time." }, answer, check });
const FINE = [problem("first", "return 2 + 3;"), problem("second", "return F(2).add(3);"), problem("third", "var n = 2; for (var i = 0; i < 3; i++) { n += 1; } return n;")];
const STUCK = problem("stuck", "var n = 2; while (true) { n += 1; }");

test("the checks run in a worker, as the device runs code or in the interpreter the page carries, with one result either way", async () => {
  const pack = { problem: FINE };
  const native = await ran(pack, workerLike(true)), interpreted = await ran(pack, workerLike(false));
  assert.equal(native.how, "native");
  assert.equal(interpreted.how, "sval");
  assert.deepEqual(native.results.map(said), ["ok", "ok", "ok"]);
  assert.deepEqual(JSON.parse(JSON.stringify(interpreted.results)), JSON.parse(JSON.stringify(native.results)));
  // A wrong answer is the same wrong answer in both.
  const wrong = { problem: [problem("first", "return 2 + 3;", "6")] };
  assert.equal(said((await ran(wrong, workerLike(true))).results[0]), "The pack states 6 but check gives 5.");
  assert.equal(said((await ran(wrong, workerLike(false))).results[0]), "The pack states 6 but check gives 5.");
});

test("a problem whose check never ends is stopped and named, and the problems around it are still checked", async () => {
  const pack = { problem: [FINE[0], STUCK, FINE[1], FINE[2]] }, budget = { ...Checks.BUDGET };
  let workers = 0;
  Checks.BUDGET.native = 400;
  try {
    const native = await ran(pack, workerLike(true, () => { workers += 1; }));
    assert.equal(native.how, "native");
    assert.deepEqual(native.results.map((r) => r.id), ["first", "stuck", "second", "third"]);
    assert.deepEqual(native.results.map(said), ["ok", "Its checks were stopped after 0.4 seconds: one of them may never end. The other problems were still checked.", "ok", "ok"]);
    assert.equal(workers, 2, "one worker was stopped with the problem, and a second checked the rest");
    // The interpreter counts the check's turns, so it is stopped by the count and the same worker goes on.
    workers = 0;
    const interpreted = await ran(pack, workerLike(false, () => { workers += 1; }));
    assert.equal(interpreted.how, "sval");
    assert.match(said(interpreted.results[1]), /^check could not be used\. It takes more than 1,000,000 turns of its loops and calls\./);
    assert.deepEqual([interpreted.results[0], interpreted.results[2], interpreted.results[3]].map(said), ["ok", "ok", "ok"]);
    assert.equal(workers, 1);
  } finally {
    Object.assign(Checks.BUDGET, budget);
  }
});

test("where there is no worker the page checks the answers itself, with the turns counted so that it is never left frozen", async () => {
  const none = function () { throw new Error("no workers in this viewer"); };
  page.KitCore = K;
  const pack = { problem: [FINE[0], STUCK, FINE[2]] };
  try {
    // With the interpreter at hand: as the device runs code, counted.
    page.Sval = Sval;
    const counted = await ran(pack, none);
    assert.equal(counted.how, "page");
    assert.match(said(counted.results[1]), /^check could not be used\. It takes more than 1,000,000 turns of its loops and calls\./);
    assert.deepEqual([counted.results[0], counted.results[2]].map(said), ["ok", "ok"]);
    // A viewer that forbids eval as well: the interpreter, in the page.
    const make = globalThis.Function;
    globalThis.Function = function () { throw new EvalError("This viewer forbids eval."); };
    let interpreted;
    try { interpreted = await ran(pack, none); } finally { globalThis.Function = make; }
    assert.equal(interpreted.how, "page-sval");
    assert.match(said(interpreted.results[1]), /It takes more than 1,000,000 turns/);
    assert.deepEqual([interpreted.results[0], interpreted.results[2]].map(said), ["ok", "ok"]);
    // No worker, no eval and no interpreter: the answers are unchecked, which is not the same as wrong.
    delete page.Sval;
    globalThis.Function = function () { throw new EvalError("This viewer forbids eval."); };
    let nowhere;
    try { nowhere = await ran({ problem: FINE }, none, ""); } finally { globalThis.Function = make; }
    assert.equal(nowhere.how, "error");
    assert.deepEqual(nowhere.results, [{ id: "", ok: false, notes: ["This viewer does not let a page run code, so the answers could not be checked here. Open the file in a browser."] }]);
    // No worker and no interpreter, where the page may run code: checked as the device runs it.
    const plain = await ran({ problem: FINE }, none, "");
    assert.equal(plain.how, "page");
    assert.deepEqual(plain.results.map(said), ["ok", "ok", "ok"]);
  } finally {
    delete page.KitCore;
    delete page.Sval;
  }
});

test("a worker that fails before it has checked anything leaves the page to check", async () => {
  page.KitCore = K;
  page.Sval = Sval;
  class Broken {
    constructor() { setTimeout(() => { if (this.onerror) { this.onerror({ message: "The worker's script was refused." }); } }, 5); }
    postMessage() {}
    terminate() {}
  }
  try {
    const outcome = await ran({ problem: FINE }, Broken);
    assert.equal(outcome.how, "page");
    assert.deepEqual(outcome.results.map(said), ["ok", "ok", "ok"]);
  } finally {
    delete page.KitCore;
    delete page.Sval;
  }
});

test("a worker in a viewer that forbids eval, on a page that does not carry the interpreter, hands the checks to the page", async () => {
  page.KitCore = K;
  try {
    const outcome = await ran({ problem: FINE }, workerLike(false), "");
    assert.equal(outcome.how, "page", "this test's own page may run code");
    assert.deepEqual(outcome.results.map(said), ["ok", "ok", "ok"]);
  } finally {
    delete page.KitCore;
  }
});

// The answer checks, shared by the pack page and the lesson-plan page.
//
//   KitChecks.run(pack, coreSource).then(function (r) { r.results; r.how; });
//
// coreSource is the text of web/core.js, which the worker needs to judge answers the same way the page does.
(function (root) {
  "use strict";

  // The checks run in a worker, so a check that never ends cannot freeze the page: it is stopped after 5 seconds.
  // Where the page's security rules forbid eval (some artifact viewers do), each check runs instead in sval,
  // a JavaScript interpreter that needs no eval, loaded from jsdelivr. The answers are judged the same way.
  var SVAL = "https://cdn.jsdelivr.net/npm/sval@0.6.12/dist/sval.min.js";
  var WORKER = [
    "var evalAllowed = true;",
    "try { new Function('return 1')(); } catch (e) { evalAllowed = false; }",
    "function interpreted(code, figure) {",
    "  try {",
    "    var it = new Sval({ ecmaVer: 2019, sandBox: true });",
    "    it.import({ F: KitCore.F, range: KitCore.range, sum: KitCore.sum, figure: figure });",
    "    it.run('exports.answer = (function () {\\n' + code + '\\n})();');",
    "    return KitCore.judge(it.exports.answer);",
    "  } catch (e) { return { error: (e && e.message) || String(e) }; }",
    "}",
    "onmessage = function (e) {",
    "  if (!evalAllowed) { importScripts(e.data.sval); }",
    "  postMessage({ results: KitCore.checkPack(e.data.pack, evalAllowed ? undefined : interpreted), how: evalAllowed ? 'native' : 'sval' });",
    "};"
  ].join("\n");

  function run(pack, coreSource) {
    return new Promise(function (resolve) {
      var worker;
      try {
        worker = new Worker(URL.createObjectURL(new Blob([coreSource + "\n" + WORKER], { type: "text/javascript" })));
      } catch (e) {
        resolve({ results: root.KitCore.checkPack(pack), how: "page" });   // no workers here: check in the page
        return;
      }
      var timer = setTimeout(function () {
        worker.terminate();
        resolve({ how: "stopped", results: (pack.problem || []).map(function (p) {
          return { id: p.id, ok: false, notes: ["The checks were stopped after 5 seconds. One of them may never end."] }; }) });
      }, 5000);
      worker.onmessage = function (e) { clearTimeout(timer); worker.terminate(); resolve(e.data); };
      worker.onerror = function (e) { clearTimeout(timer); worker.terminate(); resolve({ how: "error", results: [{ id: "?", ok: false, notes: [e.message || "The checks could not run."] }] }); };
      worker.postMessage({ pack: pack, sval: SVAL });
    });
  }

  root.KitChecks = { run: run, SVAL: SVAL };
})(typeof self !== "undefined" ? self : this);

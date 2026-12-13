// The answer checks, shared by the pack page and the lesson-plan page.
//
//   KitChecks.run(pack, coreSource, interpreterSource).then(function (r) { r.results; r.how; });
//
// coreSource is the text of web/core.js, which the worker needs to judge answers the same way the page does.
// interpreterSource is the text of web/sval.min.js, the interpreter that runs a check where a page may not run code.
// The page carries both, so the checks need no network.
//
// r.how says where the checks ran: "native" (a worker, as the device runs code), "sval" (a worker, in the
// interpreter), "page" and "page-sval" (the same two in the page itself, where there is no worker), or "error"
// (nowhere: this viewer lets a page run nothing).
(function (root) {
  "use strict";

  // The checks run in a worker, so a check that never ends cannot freeze the page. Each problem has its own time:
  // one that takes longer is stopped and named, and the others are still checked. Where the page's security rules
  // forbid eval (some artifact viewers do), each check runs instead in sval, a JavaScript interpreter that needs no
  // eval, and is judged the same way. The interpreter is slower, and counts a check's turns to stop one that never
  // ends: the count is its limit, the same on every device. Its time here is only for what no count sees, and is
  // long enough for a slow tablet to finish a check that the count lets through (about 4 seconds on a fast laptop).
  var BUDGET = { native: 5000, sval: 120000 };
  // How long the worker has to load the engine and say so.
  var TO_START = 20000;

  var WORKER = [
    "var evalAllowed = true;",
    "try { new Function('return 1')(); } catch (e) { evalAllowed = false; }",
    "var how = evalAllowed ? 'native' : typeof Sval === 'function' ? 'sval' : 'none';",
    "onmessage = function (e) {",
    "  var have = e.data.have || {};",
    "  var results = KitCore.checkPack(e.data.pack, how === 'native' ? undefined : KitCore.interpreter(Sval), {",
    "    have: function (at) { return have[at] || null; },",
    "    before: function (at, id) { postMessage({ start: at, id: id }); },",
    "    after: function (at, results) { postMessage({ done: at, results: results }); }",
    "  });",
    "  postMessage({ end: true, results: results });",
    "};",
    // The engine is loaded: the page starts counting time from here.
    "postMessage({ ready: true, how: how });"
  ].join("\n");

  function canRunCode() {
    try { return new Function("return 1")() === 1; } catch (e) { return false; }
  }
  // Nowhere to run a check: no worker that can, and a page that may not.
  function cannot() {
    return { how: "error", results: [{ id: "", ok: false, notes: ["This viewer does not let a page run code, so the answers could not be checked here. Open the file in a browser."] }] };
  }
  // The checks in the page itself, where there is no worker to run them in. With the interpreter at hand a check's
  // turns are counted, so one that never ends is stopped and the page is not left frozen.
  function inPage(pack, interpreterSource) {
    var allowed = canRunCode();
    if (typeof root.Sval !== "function" && interpreterSource && root.document) {
      try {
        var script = root.document.createElement("script");
        script.textContent = interpreterSource;
        root.document.head.appendChild(script);
        root.document.head.removeChild(script);
      } catch (e) { /* the page goes on without it */ }
    }
    var Sval = typeof root.Sval === "function" ? root.Sval : null;
    if (!Sval && !allowed) { return cannot(); }
    try {
      if (!Sval) { return { results: root.KitCore.checkPack(pack), how: "page" }; }
      return { results: root.KitCore.checkPack(pack, allowed ? root.KitCore.counting(Sval) : root.KitCore.interpreter(Sval)), how: allowed ? "page" : "page-sval" };
    } catch (e) {
      return cannot();
    }
  }

  function dslReportToResults(report) {
    var schemaNotes = report.schema_errors || [];
    if (schemaNotes.length && !(report.results || []).length) {
      return [{ id: "pack", ok: false, notes: schemaNotes, doubts: [] }];
    }
    return (report.results || []).map(function (r, idx) {
      var kept = {};
      Object.keys(r.kept || {}).forEach(function (name) {
        var entry = r.kept[name];
        kept[name] = {
          text: entry.formatted,
          tex: entry.tex !== undefined ? entry.tex : entry.formatted,
          math: Boolean(entry.math),
          number: Boolean(entry.number),
          expression: Boolean(entry.expression)
        };
      });
      var notes = (idx === 0 ? schemaNotes : []).concat(r.errors || []);
      var out = { id: r.id, ok: Boolean(r.ok && notes.length === 0), notes: notes, doubts: r.doubts || [], kept: kept };
      if (Array.isArray(r.traps) && r.traps.length) { out.traps = r.traps; }
      // What the drawing engine needs to set the key's picture beside, and what the page groups and counts by.
      ["worked", "of", "open", "proof", "words"].forEach(function (field) { if (r[field] !== undefined) { out[field] = r[field]; } });
      return out;
    });
  }

  function runDslWasm(pack) {
    var tag = root.document && root.document.getElementById("kit-wasm");
    var b64 = tag ? tag.textContent.trim() : "";
    if (!b64 || typeof WebAssembly !== "object" || typeof atob !== "function") {
      if (Array.isArray(pack.dsl_verified)) {
        return Promise.resolve({ how: "wasm-build", results: pack.dsl_verified });
      }
      return Promise.resolve(cannot());
    }
    try {
      var bin = atob(b64), bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) { bytes[i] = bin.charCodeAt(i); }
      return WebAssembly.instantiate(bytes, {}).then(function (loaded) {
        var exp = loaded.instance.exports;
        var enc = new TextEncoder().encode(JSON.stringify(pack));
        var inPtr = exp.alloc(enc.length);
        new Uint8Array(exp.memory.buffer, inPtr, enc.length).set(enc);
        var packed;
        try { packed = exp.check_pack_json(inPtr, enc.length); } finally { exp.dealloc(inPtr, enc.length); }
        var outPtr = Number(packed >> 32n), outLen = Number(packed & 0xffffffffn), text;
        try { text = new TextDecoder().decode(new Uint8Array(exp.memory.buffer, outPtr, outLen)); } finally { exp.dealloc(outPtr, outLen); }
        var results = dslReportToResults(JSON.parse(text));
        // What the page draws and typesets is checked by the engine that draws it.
        try { results = root.KitCore.withDrawn(results, root.KitCore.drawnChecks(pack, results)); }
        catch (e) { results.push({ id: "pack", ok: false, notes: ["The page could not check its pictures and its LaTeX: " + (e && e.message || e) + "."], doubts: [] }); }
        return { how: "wasm", results: results };
      }).catch(function () {
        if (Array.isArray(pack.dsl_verified)) {
          return { how: "wasm-build", results: pack.dsl_verified };
        }
        return cannot();
      });
    } catch (e) {
      if (Array.isArray(pack.dsl_verified)) {
        return Promise.resolve({ how: "wasm-build", results: pack.dsl_verified });
      }
      return Promise.resolve(cannot());
    }
  }

  function run(pack, coreSource, interpreterSource) {
    if (pack && pack.checker === "dsl") { return runDslWasm(pack); }
    return new Promise(function (resolve) {
      var have = {}, tried = 0;
      // The page draws "checking" first, and then the checks hold it for a moment.
      function here() { setTimeout(function () { resolve(inPage(pack, interpreterSource)); }, 0); }
      function start() {
        var worker, timer = null, how = null, current = null;
        tried += 1;
        try {
          worker = new Worker(URL.createObjectURL(new Blob([coreSource, "\n", interpreterSource || "", "\n", WORKER], { type: "text/javascript" })));
        } catch (e) {
          here();   // no workers here: check in the page
          return;
        }
        function stop() { clearTimeout(timer); worker.onmessage = worker.onerror = null; worker.terminate(); }
        function within(ms, late) { clearTimeout(timer); timer = setTimeout(late, ms); }
        // A worker that never loads, or that fails before it has checked anything, leaves the page to check.
        within(TO_START, function () { stop(); here(); });
        worker.onerror = function (e) {
          if (e && e.preventDefault) { e.preventDefault(); }
          stop();
          if (how === null && tried === 1) { here(); return; }
          resolve({ how: "error", results: [{ id: "", ok: false, notes: [(e && e.message) || "The checks could not run."] }] });
        };
        worker.onmessage = function (e) {
          var data = e.data;
          if (data.ready) {
            how = data.how;
            if (how === "none") { stop(); here(); return; }
            worker.postMessage({ pack: pack, have: have });
            return;
          }
          if (data.start !== undefined) {
            current = data;
            within(BUDGET[how], function () {
              stop();
              // This problem is stopped and named, and a new worker checks the ones after it.
              have[current.start] = [{ id: current.id, ok: false, stopped: true, notes: ["Its checks were stopped after " + BUDGET[how] / 1000 + " seconds: one of them may never end. " +
                "The other problems were still checked."] }];
              start();
            });
            return;
          }
          if (data.done !== undefined) { have[data.done] = data.results; clearTimeout(timer); return; }
          if (data.end) { stop(); resolve({ results: data.results, how: how }); }
        };
      }
      start();
    });
  }

  root.KitChecks = { run: run, BUDGET: BUDGET };
})(typeof self !== "undefined" ? self : this);

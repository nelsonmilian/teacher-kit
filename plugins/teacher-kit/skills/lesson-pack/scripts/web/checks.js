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

  // JavaScript gives each turn of "for (let i = 0; i < n; i++)" its own i, so a function made in one turn keeps that
  // turn's i. sval, to 0.6.12 at least, gives the loop one i for all its turns: such a function then sees the last
  // i, and a check could keep other values in the interpreter than it did everywhere else. So before sval runs a
  // check, each such loop is rewritten into one that sval runs the way JavaScript would:
  //
  //     for (let first = true, last; ; ) {
  //       let was = first ? [] : last();                 where the turn before left i
  //       let i = was[0];                                a new i for this turn
  //       last = function () { return [i]; };
  //       if (first) { first = false; i = (0); } else { i++; }
  //       if (!(i < n)) { break; }
  //       BODY
  //     }
  //
  // The body stays a plain statement at the end, so break, continue and return in it do what they did. (A copy back
  // in "finally" would be shorter, but sval also loses a break that passes through a finally.)
  // parse: sval's own parser, which gives where each part of the code starts and ends. source: the code.
  function eachTurnItsOwn(parse, source) {
    var count = 0;
    function isLoop(node) {
      return node.type === "ForStatement" && node.init && node.init.type === "VariableDeclaration" && node.init.kind === "let" &&
        node.init.declarations.every(function (one) { return one.id.type === "Identifier"; });
    }
    // The outermost such loops inside a node.
    function loopsIn(node, out) {
      Object.keys(node).forEach(function (key) {
        [].concat(node[key]).forEach(function (child) {
          if (!child || typeof child.type !== "string") { return; }
          if (isLoop(child)) { out.push(child); } else { loopsIn(child, out); }
        });
      });
      return out;
    }
    // A node's code, with every loop inside it rewritten.
    function text(node) {
      var out = "", at = node.start;
      loopsIn(node, []).sort(function (a, b) { return a.start - b.start; }).forEach(function (loop) {
        out += source.slice(at, loop.start) + turned(loop);
        at = loop.end;
      });
      return out + source.slice(at, node.end);
    }
    function turned(loop) {
      var mark = "__kit" + (++count) + "_", first = mark + "first", last = mark + "last", was = mark + "was", ones = loop.init.declarations;
      var names = ones.map(function (one) { return one.id.name; });
      return "for (let " + first + " = true, " + last + "; ; ) { " +
        "let " + was + " = " + first + " ? [] : " + last + "(); " +
        "let " + names.map(function (name, at) { return name + " = " + was + "[" + at + "]"; }).join(", ") + "; " +
        last + " = function () { return [" + names.join(", ") + "]; }; " +
        "if (" + first + ") { " + first + " = false; " +
        ones.map(function (one) { return one.init ? one.id.name + " = (" + text(one.init) + "); " : ""; }).join("") + "} " +
        (loop.update ? "else { " + text(loop.update) + "; } " : "") +
        (loop.test ? "if (!(" + text(loop.test) + ")) { break; } " : "") +
        text(loop.body) + " }";
    }
    return text(parse(source));
  }

  var WORKER = [
    "var evalAllowed = true;",
    "try { new Function('return 1')(); } catch (e) { evalAllowed = false; }",
    // names: what a check can use, from the core: F, range, sum, the picture, the given numbers and the rest.
    "var eachTurnItsOwn = " + eachTurnItsOwn.toString() + ";",
    "function interpreted(code, names) {",
    "  try {",
    "    var it = new Sval({ ecmaVer: 2019, sandBox: true });",
    "    it.import(names);",
    "    var source = 'exports.answer = (function () {\\n' + code + '\\n})();';",
    // Code that cannot be read is left as it is, and running it says what is wrong with it.
    "    try { source = eachTurnItsOwn(function (text) { return it.parse(text); }, source); } catch (e) { /* as written */ }",
    "    it.run(source);",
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

  root.KitChecks = { run: run, SVAL: SVAL, eachTurnItsOwn: eachTurnItsOwn };
})(typeof self !== "undefined" ? self : this);

// Shared UMD adapter for the Rust/WASM typed grader (web/wasm/math_grader.wasm).
// Sole production grading interface for Node verification, test suites, and opt-in offline
// browser pages (--on-screen). Zero network requests; fails closed (returns null -> cannotCheck)
// if the WASM module is missing, corrupt, or refuses a call.
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.KitGrader = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var encoder = new TextEncoder();
  var decoder = new TextDecoder("utf-8");

  var state = {
    instance: null,
    ready: false,
    error: null,
    readyPromise: null
  };

  function unpack(packed) {
    var big = typeof packed === "bigint" ? packed : BigInt(packed);
    var ptr = Number((big >> 32n) & 0xffffffffn);
    var len = Number(big & 0xffffffffn);
    return { ptr: ptr, len: len };
  }

  function findUnsafeNumber(value, path, seen) {
    var where = path || "value";
    if (typeof value === "bigint") {
      return where + " is a BigInt; pass a string instead";
    }
    if (typeof value === "number") {
      if (!isFinite(value)) {
        return where + " must be a finite number";
      }
      if (Number.isInteger(value) && !Number.isSafeInteger(value)) {
        return where + " is not a safe JavaScript integer";
      }
      return null;
    }
    if (value && typeof value === "object") {
      if (!seen) { seen = new WeakSet(); }
      if (seen.has(value)) { return where + " contains a circular reference"; }
      seen.add(value);
      try {
        if (Array.isArray(value)) {
          for (var i = 0; i < value.length; i++) {
            var aErr = findUnsafeNumber(value[i], (path || "") + "[" + i + "]", seen);
            if (aErr) { return aErr; }
          }
        } else {
          var keys = Object.keys(value);
          for (var k = 0; k < keys.length; k++) {
            var key = keys[k];
            var oErr = findUnsafeNumber(value[key], path ? path + "." + key : key, seen);
            if (oErr) { return oErr; }
          }
        }
      } finally {
        seen.delete(value);
      }
    }
    return null;
  }

  function callJson(fnName, payload) {
    var inst = state.instance;
    if (!inst) { return null; }
    var exp = inst.exports;
    if (!exp || typeof exp[fnName] !== "function" || typeof exp.alloc !== "function" || typeof exp.dealloc !== "function") {
      return null;
    }
    var unsafe = findUnsafeNumber(payload, "", null);
    if (unsafe) {
      state.error = unsafe;
      return null;
    }
    var input = encoder.encode(JSON.stringify(payload));
    var inPtr = 0;
    var outPtr = 0;
    var outLen = 0;
    try {
      inPtr = exp.alloc(input.length);
      if (input.length > 0) {
        new Uint8Array(exp.memory.buffer, inPtr, input.length).set(input);
      }
      var res = unpack(exp[fnName](inPtr, input.length));
      outPtr = res.ptr;
      outLen = res.len;
      var text = decoder.decode(new Uint8Array(exp.memory.buffer, outPtr, outLen));
      return JSON.parse(text);
    } catch (error) {
      state.error = String(error && error.message ? error.message : error);
      return null;
    } finally {
      try { if (inPtr && input.length > 0) { exp.dealloc(inPtr, input.length); } } catch (_) {}
      try { if (outPtr && outLen > 0) { exp.dealloc(outPtr, outLen); } } catch (_) {}
    }
  }

  function decodeBase64(b64) {
    var clean = String(b64 || "").replace(/\s+/g, "");
    if (!clean) { return null; }
    if (typeof Buffer !== "undefined") {
      return new Uint8Array(Buffer.from(clean, "base64"));
    }
    var bin = atob(clean);
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return bytes;
  }

  function loadNodeBytes(customPath) {
    var fs = require("fs");
    var path = require("path");
    var candidates = customPath ? [customPath] : [
      path.join(__dirname, "wasm", "math_grader.wasm"),
      path.join(__dirname, "..", "wasm", "math_grader.wasm"),
      path.join(__dirname, "..", "web", "wasm", "math_grader.wasm")
    ];
    for (var i = 0; i < candidates.length; i++) {
      if (fs.existsSync(candidates[i])) {
        return new Uint8Array(fs.readFileSync(candidates[i]));
      }
    }
    throw new Error("Missing math_grader.wasm; run `python3 tools/build_wasm.py`");
  }

  function ensureNodeInstance() {
    if (state.instance) { return true; }
    if (state.error) { return false; }
    if (typeof process === "undefined" || !process.versions || !process.versions.node) {
      return false;
    }
    try {
      var bytes = loadNodeBytes();
      var mod = new WebAssembly.Module(bytes);
      state.instance = new WebAssembly.Instance(mod, {});
      state.ready = true;
      state.error = null;
      return true;
    } catch (error) {
      state.instance = null;
      state.ready = false;
      state.error = String(error && error.message ? error.message : error);
      return false;
    }
  }

  function initBrowser(source) {
    state.instance = null;
    state.ready = false;
    state.error = null;
    var bytes = null;
    try {
      if (source instanceof Uint8Array) {
        bytes = source;
      } else if (typeof source === "string") {
        bytes = decodeBase64(source);
      } else if (typeof document !== "undefined") {
        var tag = document.getElementById("kit-grader-wasm");
        if (tag && tag.textContent) {
          bytes = decodeBase64(tag.textContent);
        }
      }
    } catch (error) {
      state.error = String(error && error.message ? error.message : error);
      state.readyPromise = Promise.resolve(false);
      return state.readyPromise;
    }
    if (!bytes || !bytes.length) {
      state.error = "grader wasm missing";
      state.readyPromise = Promise.resolve(false);
      return state.readyPromise;
    }
    // The page embeds the WASM gzipped before base64. Inflate first when the gzip magic is present;
    // raw WASM bytes (or corrupt bytes that are not gzip) go straight to compileBytes and fail closed.
    if (bytes.length > 1 && bytes[0] === 0x1f && bytes[1] === 0x8b) {
      var inflated = inflateGzip(bytes).then(function (raw) {
        return compileBytes(raw);
      }).catch(function (error) {
        state.instance = null;
        state.ready = false;
        state.error = String(error && error.message ? error.message : error);
        return false;
      });
      state.readyPromise = inflated;
      return inflated;
    }
    return compileBytes(bytes);
  }

  function inflateGzip(bytes) {
    if (typeof DecompressionStream === "undefined" || typeof Blob === "undefined" || typeof Response === "undefined") {
      return Promise.reject(new Error("grader wasm is gzip-compressed but this browser has no DecompressionStream"));
    }
    var stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
    return new Response(stream).arrayBuffer().then(function (buffer) {
      return new Uint8Array(buffer);
    });
  }

  function compileBytes(bytes) {
    // Try synchronous compilation first (works offline in modern Chromium/V8 up to 8 MB, so immediate clicks
    // grade synchronously). If a browser enforces a smaller main-thread sync cap (RangeError), fall back to
    // async WebAssembly.instantiate offline. Corrupt WASM fails closed to ready=false (cannotCheck).
    try {
      var mod = new WebAssembly.Module(bytes);
      state.instance = new WebAssembly.Instance(mod, {});
      state.ready = true;
      state.error = null;
      state.readyPromise = Promise.resolve(true);
      return state.readyPromise;
    } catch (syncError) {
      if (!(syncError instanceof RangeError)) {
        state.instance = null;
        state.ready = false;
        state.error = String(syncError && syncError.message ? syncError.message : syncError);
        state.readyPromise = Promise.resolve(false);
        return state.readyPromise;
      }
    }
    var promise = WebAssembly.instantiate(bytes, {}).then(function (out) {
      state.instance = out.instance || out;
      state.ready = true;
      state.error = null;
      return true;
    }).catch(function (error) {
      state.instance = null;
      state.ready = false;
      state.error = String(error && error.message ? error.message : error);
      return false;
    });
    state.readyPromise = promise;
    return promise;
  }

  // What {given.a} in a prompt stands for, as text: single values only, since a letter asked for is never in a list.
  function givenAsText(given) {
    var out = {};
    Object.keys(given && typeof given === "object" ? given : {}).forEach(function (name) {
      if (typeof given[name] === "string" || typeof given[name] === "number") { out[name] = String(given[name]); }
    });
    return out;
  }

  function sanitizeRequest(problem, typed, options) {
    var opts = options || {};
    var res = opts.result;
    var cleanResult = undefined;
    if (res && typeof res === "object") {
      cleanResult = {
        ok: res.ok,
        worked: res.worked,
        structure: res.structure,
        anyOrder: res.anyOrder,
        region: res.region,
        matrix: res.matrix,
        coordinates: res.coordinates,
        clock: res.clock,
        ratio: res.ratio,
        factorMode: res.factorMode,
        response: res.response,
        division: res.division,
        primitiveLetters: res.primitiveLetters,
        anyForm: res.anyForm,
        derivation: res.derivation
      };
    }
    var cleanProblem = problem && typeof problem === "object" ? {
      id: problem.id,
      answer: problem.answer,
      show_as: problem.show_as,
      response: problem.response,
      within: problem.within,
      unit: problem.unit,
      choices: problem.choices,
      open: problem.open,
      proof: problem.proof,
      varies: problem.varies,
      math: problem.math,
      letters: problem.letters,
      text: problem.text,
      given: givenAsText(problem.given),
      language: problem.language
    } : {};
    var cleanOptions = {
      language: opts.language,
      sourceLanguage: opts.sourceLanguage,
      numbers: opts.numbers,
      letters: opts.letters,
      model: opts.model,
      meaning: opts.meaning,
      shade: Array.isArray(opts.shade) ? opts.shade.map(function (s) { return s === undefined || s === null ? "" : String(s); }) : undefined,
      result: cleanResult
    };
    var cleanTyped = typed === undefined || typed === null ? "" : typed;
    return { problem: cleanProblem, typed: cleanTyped, options: cleanOptions };
  }

  function gradeTyped(problem, typed, options) {
    if (!state.instance && !ensureNodeInstance()) { return null; }
    if (!problem || typeof problem !== "object") { return null; }
    var out = callJson("grade_typed", sanitizeRequest(problem, typed, options));
    if (!out || !Object.prototype.hasOwnProperty.call(out, "grade")) { return null; }
    return out.grade;
  }

  function typedFits(problem, typed, options) {
    var grade = gradeTyped(problem, typed, options);
    return grade === null ? null : grade === "right";
  }

  function readEndpoint(text, options) {
    if (typeof text !== "string" && typeof text !== "number") { return null; }
    if (typeof text === "number" && (!isFinite(text) || (Number.isInteger(text) && !Number.isSafeInteger(text)))) {
      state.error = "endpoint is not a safe JavaScript integer";
      return null;
    }
    if (!state.instance && !ensureNodeInstance()) { return null; }
    var opts = options || {};
    var out = callJson("read_endpoint", {
      text: String(text),
      numbers: opts.numbers,
      language: opts.language
    });
    if (!out || !out.ok || typeof out.value !== "number" || !isFinite(out.value)) { return null; }
    return out;
  }

  function version() {
    if (!state.instance && !ensureNodeInstance()) { return null; }
    var exp = state.instance.exports;
    if (!exp || typeof exp.grader_version !== "function") { return null; }
    var res = unpack(exp.grader_version());
    try {
      return decoder.decode(new Uint8Array(exp.memory.buffer, res.ptr, res.len));
    } finally {
      try { if (res.ptr && res.len > 0) { exp.dealloc(res.ptr, res.len); } } catch (_) {}
    }
  }

  // Auto-initialize offline in browser when inline base64 WASM tag is present.
  if (typeof window !== "undefined" && typeof document !== "undefined") {
    initBrowser();
  }

  return {
    get ready() { return state.ready; },
    get error() { return state.error; },
    get readyPromise() {
      if (state.readyPromise) { return state.readyPromise; }
      return Promise.resolve(ensureNodeInstance());
    },
    init: initBrowser,
    version: version,
    gradeTyped: gradeTyped,
    typedFits: typedFits,
    readEndpoint: readEndpoint
  };
});

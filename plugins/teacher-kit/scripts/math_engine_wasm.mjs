// Shared by the Node CLI and the offline browser demo. Supply the compiled
// math_engine.wasm bytes. No user code is evaluated in this module.
const ENCODER = new TextEncoder();
const DECODER = new TextDecoder();

export function parseJsonPreserveUnsafeInts(rawText) {
  return JSON.parse(rawText, (_key, value, context) => {
    if (
      typeof value === "number" &&
      !Number.isSafeInteger(value) &&
      context &&
      typeof context.source === "string" &&
      /^-?\d+(?:[eE]\+?\d+)?$/.test(context.source)
    ) {
      return context.source;
    }
    return value;
  });
}

export function findUnsafeNumber(value, path = "", seen = new WeakSet()) {
  const where = path || "value";
  if (typeof value === "bigint") {
    return `${where} is a BigInt; pass exact raw JSON or a string instead`;
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      return `${where} must be a finite number (got ${value})`;
    }
    if (Number.isInteger(value) && !Number.isSafeInteger(value)) {
      return `${where} (${value}) is not a safe JavaScript integer (pass exact raw JSON or a string)`;
    }
    return null;
  }
  if (value && typeof value === "object") {
    if (seen.has(value)) {
      return `${where} contains a circular reference`;
    }
    seen.add(value);
    try {
      if (Array.isArray(value)) {
        for (let i = 0; i < value.length; i++) {
          const err = findUnsafeNumber(value[i], `${path}[${i}]`, seen);
          if (err) return err;
        }
      } else {
        for (const [key, item] of Object.entries(value)) {
          const child = path ? `${path}.${key}` : key;
          const err = findUnsafeNumber(item, child, seen);
          if (err) return err;
        }
      }
    } finally {
      seen.delete(value);
    }
  }
  return null;
}

export async function instantiateMathEngine(bytes) {
  const { instance } = await WebAssembly.instantiate(bytes, {});
  const {
    memory,
    alloc,
    dealloc,
    kit_version,
    check_pack_json,
    eval_dsl,
    eval_math,
    check_chain,
    verify_proof,
    linear_problem,
    step_chain,
    sturm_roots,
    typed_wrong,
    plot_value,
  } = instance.exports;

  function readPacked(packed) {
    const ptr = Number(packed >> 32n);
    const len = Number(packed & 0xffffffffn);
    try {
      const view = new Uint8Array(memory.buffer, ptr, len);
      return DECODER.decode(view);
    } finally {
      dealloc(ptr, len);
    }
  }

  function callText(fn, text) {
    const encoded = ENCODER.encode(text);
    const inPtr = alloc(encoded.length);
    new Uint8Array(memory.buffer, inPtr, encoded.length).set(encoded);
    let packed;
    try {
      packed = fn(inPtr, encoded.length);
    } finally {
      dealloc(inPtr, encoded.length);
    }
    return readPacked(packed);
  }

  function callJson(fn, payload) {
    const err = findUnsafeNumber(payload);
    if (err) return { ok: false, error: err };
    return parseJsonPreserveUnsafeInts(callText(fn, JSON.stringify(payload)));
  }

  function checkPackJson(pack) {
    if (typeof pack !== "string") {
      const err = findUnsafeNumber(pack);
      if (err) return { ok: false, schema_errors: [err], results: [] };
    }
    return parseJsonPreserveUnsafeInts(callText(check_pack_json, typeof pack === "string" ? pack : JSON.stringify(pack)));
  }

  // The caller supplies the assignment separately from the model's proposed
  // teaching options. Use exactly the worksheet checker and its language rules.
  function lesson(operation, statement, options = {}) {
    if (!options || typeof options !== "object" || Array.isArray(options) ||
        Object.hasOwn(options, "statement") || Object.hasOwn(options, "operation")) {
      return {ok: false, error: "Expected lesson options without a replacement assignment"};
    }
    const {lang = "en", numbers, ...fields} = options;
    if (lang !== "en" && lang !== "es") return {ok: false, error: "Choose en or es"};
    const math = {...fields, operation, statement};
    const pack = {checker: "dsl", langs: [lang],
      problem: [{id: "linear", level: "practice", form: "direct", math}]};
    if (numbers !== undefined) pack.numbers = numbers;
    const report = checkPackJson(pack);
    if (!report.ok) {
      const issues = report.schema_errors.concat(report.results.flatMap(r => [...r.errors, ...r.doubts]));
      return {ok: false, error: issues.join(". ") || "Could not check this lesson"};
    }
    const {lesson, derivation} = report.results[0];
    return {ok: true, formatted: lesson.answer, lesson, derivation};
  }

  function fractionLesson(task, given, proposal, options = {}) {
    if (!task || typeof task !== "object" || Array.isArray(task) ||
        Object.hasOwn(task, "operation") || Object.hasOwn(task, "proposal") || Object.hasOwn(task, "given")) {
      return {ok: false, error: "Expected caller-owned fraction task without operation, given, or proposal"};
    }
    if (!given || typeof given !== "object" || Array.isArray(given)) {
      return {ok: false, error: "Expected given values as an object"};
    }
    for (const [key, val] of Object.entries(given)) {
      if (typeof val === "bigint" || (typeof val === "number" && !Number.isSafeInteger(val))) {
        return {ok: false, error: `given.${key} must be a safe JavaScript integer (use raw JSON for larger exact integers)`};
      }
    }
    const nestedGivenErr = findUnsafeNumber(given, "given");
    if (nestedGivenErr) return {ok: false, error: nestedGivenErr};
    if (task.denominator !== undefined && task.denominator !== null &&
        (typeof task.denominator === "bigint" || (typeof task.denominator === "number" && !Number.isSafeInteger(task.denominator)))) {
      return {ok: false, error: "task.denominator must be a safe JavaScript integer (use raw JSON for larger exact integers)"};
    }
    const nestedTaskErr = findUnsafeNumber(task, "task");
    if (nestedTaskErr) return {ok: false, error: nestedTaskErr};
    if (proposal !== undefined && typeof proposal !== "string") {
      return {ok: false, error: "Expected proposal to be a DSL string"};
    }
    const {langs = ["en"]} = options || {};
    if (!Array.isArray(langs) || !langs.length || langs.some(l => l !== "en" && l !== "es")) {
      return {ok: false, error: "Choose langs from en and es"};
    }
    const math = {...task, operation: "add_like_fractions"};
    if (proposal !== undefined) math.proposal = proposal;
    const report = checkPackJson({checker: "dsl", langs,
      problem: [{id: "fractions", level: "practice", form: "direct", given, math}]});
    if (!report.ok) {
      const issues = report.schema_errors.concat(report.results.flatMap(r => [...r.errors, ...r.doubts]));
      return {ok: false, error: issues.join(". ") || "Could not check this fraction lesson"};
    }
    const {lesson, derivation} = report.results[0];
    return {ok: true, formatted: lesson.answer, lesson, derivation};
  }

  const evalDsl = (expr, opts = {}) => callJson(eval_dsl, { expr, ...opts });
  const plotValue = (req) => callJson(plot_value, req);

  function exactUnitTrig(deg) {
    if (typeof deg !== "string" || !/^-?\d+(?:\/\d+)?$/.test(deg.trim())) return null;
    const trimmed = deg.trim();
    const c = evalDsl(`cos(degrees(${trimmed}))`);
    const s = evalDsl(`sin(degrees(${trimmed}))`);
    if (!c.ok || !s.ok) return null;
    return { cos: c.latex ?? c.formatted, sin: s.latex ?? s.formatted };
  }

  return {
    version: () => readPacked(kit_version()),
    checkPackJson,
    linearLesson: (statement, options) => lesson("isolate", statement, options),
    powerLesson: (statement, options) => lesson("power_roots", statement, options),
    fractionLesson,
    evalDsl,
    evalMath: (expr) => callJson(eval_math, { expr }),
    tryMath: (expr) => callJson(eval_math, { expr, try_dsl: true }),
    checkChain: (start, steps) => callJson(check_chain, { start, steps }),
    plotValue,
    exactUnitTrig,
    solveLinear: (statement) => callJson(linear_problem, { statement }),
    verifyLinear: (statement, derivation) => callJson(linear_problem, { statement, derivation: derivation ?? null }),
    certifyStepChain: (task) => callJson(step_chain, { task }),
    verifyStepChain: (certificate, task) =>
      callJson(step_chain, { task, certificate: certificate ?? null }),
    certifySturmRoots: (poly) => callJson(sturm_roots, { poly }),
    verifySturmRoots: (certificate, poly) =>
      callJson(sturm_roots, { poly, certificate: certificate ?? null }),
    verifyProof: (steps, varName = "x") => callJson(verify_proof, { steps, var: varName }),
    typedWrong: (text, marks) => {
      const payload = marks ? { text, marks } : { text };
      const err = findUnsafeNumber(payload);
      if (err) return [err];
      return parseJsonPreserveUnsafeInts(callText(typed_wrong, JSON.stringify(payload)));
    },
  };
}

/** Render only the fixed mathematical markup emitted by the Rust lesson builder. */
export function lessonText(lesson, lang = "en") {
  const given = lesson.given && typeof lesson.given === "object" ? lesson.given : null;
  function plain(line) {
    return line
      .replace(/\{given\.([A-Za-z_][A-Za-z0-9_]*)\}/g, (match, name) => {
        if (!given || !Object.hasOwn(given, name)) return match;
        const val = given[name];
        if (typeof val === "number" && !Number.isSafeInteger(val)) {
          throw new RangeError(`given.${name} is not a safe JavaScript integer; pass exact decimal string or use raw checkPackJson`);
        }
        return String(val);
      })
      .replaceAll("{}", lesson.answer)
      .replace(/(\d+)\\frac\{([^{}]+)\}\{([^{}]+)\}/g, "$1 $2/$3")
      .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, "$1/$2")
      .replace(/\\sqrt\[3\]\{(-?\d+)\}/g, "∛($1)").replace(/\\sqrt\{(\d+)\}/g, "√($1)")
      .replaceAll("{,}", ",").replaceAll("\\,", "\u00a0")
      .replaceAll("\\(", "").replaceAll("\\)", "").replaceAll("\\cdot ", "·")
      .replaceAll("\\le ", "≤").replaceAll("\\ge ", "≥");
  }
  return {
    prompt: plain(lesson.text[lang]),
    steps: lesson.solution[lang].map(plain),
    hints: lesson.hints[lang].map(plain),
  };
}

/** Convert a raw Rust/WASM checkPackJson report into the KitResults array without depending on web/core.js. */
export function reportToKitResults(report, _pack) {
  const schemaNotes = report.schema_errors || [];
  if (schemaNotes.length && !(report.results || []).length) {
    return [{ id: "pack", ok: false, notes: schemaNotes, doubts: [] }];
  }
  return (report.results || []).map((r, idx) => {
    const kept = {};
    for (const name of Object.keys(r.kept || {})) {
      const entry = r.kept[name];
      kept[name] = {
        text: entry.formatted,
        tex: entry.tex != null ? entry.tex : entry.formatted,
        math: Boolean(entry.math),
        number: Boolean(entry.number),
        expression: Boolean(entry.expression),
      };
    }
    const notes = (idx === 0 ? schemaNotes : []).concat(r.errors || []);
    const out = { id: r.id, ok: Boolean(r.ok && notes.length === 0), notes, doubts: r.doubts || [], kept };
    if (Array.isArray(r.traps) && r.traps.length) {
      out.traps = r.traps;
    }
    if (Array.isArray(r.known) && r.known.length) {
      out.known = r.known;
    }
    for (const field of ["worked", "number_line", "box_plot", "shaded", "of", "open", "proof", "words", "derivation", "linear_reader", "division"]) {
      if (r[field] !== undefined) out[field] = r[field];
    }
    if (typeof r.of === "string" && typeof r.id === "string" && r.id.startsWith(`${r.of}.`)) {
      out.part = r.id.slice(r.of.length + 1);
    }
    const worked = r.worked || {};
    const value = worked.value;
    switch (worked.kind) {
      case "structured":
        if (value.form === "sequence") {
          out.anyOrder = !value.ordered;
        } else if (value.form === "primitive") {
          out.structure = "primitive";
          out.primitiveLetters = value.variable ? [value.variable] : [];
        } else if (value.form === "expression") {
          out.structure = "expression";
        } else if (value.form === "notation") {
          out.structure = value.sigma ? "sigma" : "integral";
        } else if (value.form === "divided") {
          out.structure = "divided";
          if (r.division !== undefined) out.division = r.division;
        } else if (value.form === "equivalent") {
          out.anyForm = true;
        } else if (value.form !== "equation") {
          out.structure = value.form;
        }
        break;
      case "region":
      case "interval":
        out.region = true;
        break;
      case "set":
        out.anyOrder = true;
        if (Array.isArray(value) && value.length === 1) {
          const only = value[0] || {};
          if (only.kind === "point" && only.value) {
            out.coordinates = { vector: false, parts: [only.value.x, only.value.y] };
          } else if (only.kind === "structured" && only.value && only.value.form === "exact_point") {
            out.structure = "exact_point";
          }
        }
        break;
      case "formula":
        out.structure = "formula";
        break;
      case "point":
        out.coordinates = { vector: false, parts: [value.x, value.y] };
        break;
      case "vector":
        out.coordinates = { vector: true, parts: [value.dx, value.dy] };
        break;
      case "coordinates":
        out.coordinates = value;
        break;
      case "matrix":
        out.matrix = value.data;
        break;
      case "factored":
        out.response = { kind: "factored" };
        if (value.mode) out.factorMode = value.mode;
        else if (value.only_common) out.factorMode = "gcf";
        break;
      case "written":
        if (value.form === "time") {
          out.clock = { minutes: value.clock.minutes, style: { Face: "face", Day: "12", Military: "24" }[value.clock.style] };
        }
        if (value.form === "ratio") out.ratio = value.parts;
        if (value.form === "fraction" && value.whole === null) {
          out.response = { kind: "fraction", denominator: value.bottom };
        }
        break;
    }
    return out;
  });
}

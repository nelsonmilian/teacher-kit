// Shared by the Node CLI and the offline browser demo. Supply the compiled
// math_engine.wasm bytes. No user code is evaluated in this module.
const ENCODER = new TextEncoder();
const DECODER = new TextDecoder();

export async function instantiateMathEngine(bytes) {
  const { instance } = await WebAssembly.instantiate(bytes, {});
  const {
    memory,
    alloc,
    dealloc,
    kit_version,
    validate_pack_toml,
    check_pack_toml,
    check_pack_json,
    check_plan_toml,
    eval_dsl,
    verify_proof,
    linear_problem,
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

  function checkPackJson(pack) {
    return JSON.parse(callText(check_pack_json, typeof pack === "string" ? pack : JSON.stringify(pack)));
  }

  // The caller supplies the assignment separately from the model's proposed
  // teaching options. Use exactly the worksheet checker and its language rules.
  function lesson(operation, statement, options = {}) {
    if (!options || typeof options !== "object" || Array.isArray(options) ||
        Object.hasOwn(options, "statement") || Object.hasOwn(options, "operation")) {
      return {ok: false, error: "Expected lesson options without a replacement assignment"};
    }
    const {lang = "en", ...fields} = options;
    if (lang !== "en" && lang !== "es") return {ok: false, error: "Choose en or es"};
    const math = {...fields, operation, statement};
    const report = checkPackJson({checker: "dsl", langs: [lang],
      problem: [{id: "linear", level: "practice", form: "direct", math}]});
    if (!report.ok) {
      const issues = report.schema_errors.concat(report.results.flatMap(r => [...r.errors, ...r.doubts]));
      return {ok: false, error: issues.join(". ") || "Could not check this lesson"};
    }
    const {lesson, derivation} = report.results[0];
    return {ok: true, formatted: lesson.answer, lesson, derivation};
  }

  return {
    version: () => readPacked(kit_version()),
    validatePackToml: (toml) => JSON.parse(callText(validate_pack_toml, toml)),
    checkPackToml: (toml) => JSON.parse(callText(check_pack_toml, toml)),
    checkPackJson,
    linearLesson: (statement, options) => lesson("isolate", statement, options),
    powerLesson: (statement, options) => lesson("power_roots", statement, options),
    checkPlanToml: (toml) => JSON.parse(callText(check_plan_toml, toml)),
    evalDsl: (expr, opts = {}) => JSON.parse(callText(eval_dsl, JSON.stringify({ expr, ...opts }))),
    solveLinear: (statement) => JSON.parse(callText(linear_problem, JSON.stringify({ statement }))),
    verifyLinear: (statement, derivation) =>
      JSON.parse(callText(linear_problem, JSON.stringify({ statement, derivation: derivation ?? null }))),
    verifyProof: (steps, varName = "x") =>
      JSON.parse(callText(verify_proof, JSON.stringify({ steps, var: varName }))),
  };
}

/** Render only the fixed mathematical markup emitted by the Rust lesson builder. */
export function lessonText(lesson, lang = "en") {
  function plain(line) {
    return line.replaceAll("{}", lesson.answer)
      .replace(/\\sqrt\[3\]\{(-?\d+)\}/g, "∛($1)").replace(/\\sqrt\{(\d+)\}/g, "√($1)")
      .replaceAll("\\(", "").replaceAll("\\)", "").replaceAll("\\cdot ", "·")
      .replaceAll("\\le ", "≤").replaceAll("\\ge ", "≥");
  }
  return {
    prompt: plain(lesson.text[lang]),
    steps: lesson.solution[lang].map(plain),
    hints: lesson.hints[lang].map(plain),
  };
}

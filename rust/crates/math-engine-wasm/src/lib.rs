use std::slice;

use serde::{Deserialize, Serialize};
use serde_json::Value as JsonValue;

#[derive(Deserialize)]
struct EvalRequest {
    expr: String,
    figure: Option<JsonValue>,
    given: Option<JsonValue>,
    show_as: Option<math_engine_core::ShowAs>,
    /// The letters said to be above zero while it runs, as { "x": "positive" }.
    letters: Option<std::collections::BTreeMap<String, String>>,
}

#[derive(Serialize)]
struct EvalResponse {
    ok: bool,
    value: Option<math_engine_core::Value>,
    formatted: Option<String>,
    latex: Option<String>,
    kept: math_engine_dsl::Kept,
    error: Option<String>,
}

impl EvalResponse {
    fn refused(error: String) -> Self {
        Self { ok: false, value: None, formatted: None, latex: None, kept: Default::default(), error: Some(error) }
    }
}

#[derive(Serialize)]
struct SchemaResponse {
    ok: bool,
    errors: Vec<String>,
}

/// Allocate `len` bytes in WASM linear memory so the host JS can pass UTF-8 strings in.
#[no_mangle]
pub extern "C" fn alloc(len: usize) -> *mut u8 {
    let mut buf = Vec::<u8>::with_capacity(len);
    let ptr = buf.as_mut_ptr();
    std::mem::forget(buf);
    ptr
}

/// Free memory previously allocated by `alloc` or returned by a WASM call.
#[no_mangle]
pub unsafe extern "C" fn dealloc(ptr: *mut u8, len: usize) {
    if !ptr.is_null() && len > 0 {
        let _ = Vec::from_raw_parts(ptr, len, len);
    }
}

/// Pack `(ptr, len)` into one `u64` (high 32 bits = ptr, low 32 bits = len) for zero-overhead FFI.
fn write_output(bytes: Vec<u8>) -> u64 {
    let boxed = bytes.into_boxed_slice();
    let len = boxed.len() as u64;
    let ptr = Box::into_raw(boxed) as *mut u8 as usize as u64;
    (ptr << 32) | len
}

unsafe fn read_utf8(ptr: *const u8, len: usize) -> Result<String, String> {
    if ptr.is_null() {
        return Err("null input pointer".into());
    }
    let slice = slice::from_raw_parts(ptr, len);
    String::from_utf8(slice.to_vec()).map_err(|e| format!("invalid UTF-8: {e}"))
}

/// Work that answers for itself where a proved check fails inside it: the caller gets a refusal to print, where a
/// trap would have ended the instance and taken the page's checker with it.
fn guarded<T>(work: impl FnOnce() -> T, refuse: impl FnOnce(String) -> T) -> T {
    match math_engine_core::certify::scope(work) {
        Ok((value, _)) => value,
        Err(refused) => refuse(format!("The answer {refused}")),
    }
}

fn refused_report(why: String) -> math_engine_schema::PackCheckReport {
    math_engine_schema::PackCheckReport { ok: false, schema_errors: vec![why], results: Vec::new() }
}

#[no_mangle]
pub extern "C" fn kit_version() -> u64 {
    write_output(env!("CARGO_PKG_VERSION").as_bytes().to_vec())
}

/// Validate a pack TOML structurally (no DSL evaluation). Returns JSON `SchemaResponse`.
#[no_mangle]
pub unsafe extern "C" fn validate_pack_toml(ptr: *const u8, len: usize) -> u64 {
    let res = match read_utf8(ptr, len) {
        Ok(src) => match toml::from_str::<math_engine_schema::Pack>(&src) {
            Ok(pack) => {
                let errors = math_engine_schema::validate_pack_schema(&pack);
                SchemaResponse {
                    ok: errors.is_empty(),
                    errors,
                }
            }
            Err(e) => SchemaResponse {
                ok: false,
                errors: vec![format!("TOML schema error: {e}")],
            },
        },
        Err(e) => SchemaResponse {
            ok: false,
            errors: vec![e],
        },
    };
    write_output(serde_json::to_vec(&res).unwrap_or_default())
}

/// Validate and verify all typed-DSL checks in a `pack.toml`. Returns JSON `PackCheckReport`.
#[no_mangle]
pub unsafe extern "C" fn check_pack_toml(ptr: *const u8, len: usize) -> u64 {
    let report = match read_utf8(ptr, len) {
        Ok(src) => guarded(|| math_engine_schema::check_pack_toml(&src), refused_report),
        Err(e) => math_engine_schema::PackCheckReport {
            ok: false,
            schema_errors: vec![e],
            results: Vec::new(),
        },
    };
    write_output(serde_json::to_vec(&report).unwrap_or_default())
}

/// Validate and verify all typed-DSL checks in an already-loaded JSON pack (ignoring extra runtime metadata).
#[no_mangle]
pub unsafe extern "C" fn check_pack_json(ptr: *const u8, len: usize) -> u64 {
    let report = match read_utf8(ptr, len).and_then(|s| {
        serde_json::from_str::<serde_json::Value>(&s).map_err(|e| format!("JSON error: {e}"))
    }) {
        Ok(mut val) => {
            // A lesson plan read as a pack carries its words as lines, checked beside its quick check.
            let lines = val.get("lines").cloned();
            // Strip runtime-only keys attached by build_page.py (e.g. benchmark_links, dsl_verified).
            if let Some(obj) = val.as_object_mut() {
                for key in [
                    "benchmark_links",
                    "dsl_verified",
                    "written_in",
                    "for",
                    "on_screen",
                    "sheets",
                    "version",
                    "versions",
                    "lines",
                    "visuals",
                ] {
                    obj.remove(key);
                }
                if obj.get("layout").is_some_and(|v| v.is_string()) {
                    obj.remove("layout");
                } else if let Some(layout) = obj.get_mut("layout").and_then(|v| v.as_object_mut()) {
                    layout.remove("css_text");
                }
            }
            match serde_json::from_value::<math_engine_schema::Pack>(val) {
                Ok(pack) => guarded(|| math_engine_schema::check_pack_with(&pack, lines.as_ref()), refused_report),
                Err(e) => math_engine_schema::PackCheckReport {
                    ok: false,
                    schema_errors: vec![format!("Pack JSON schema error: {e}")],
                    results: Vec::new(),
                },
            }
        }
        Err(e) => math_engine_schema::PackCheckReport {
            ok: false,
            schema_errors: vec![e],
            results: Vec::new(),
        },
    };
    write_output(serde_json::to_vec(&report).unwrap_or_default())
}

/// Validate and verify a `plan.toml`. Returns JSON `PackCheckReport`.
#[no_mangle]
pub unsafe extern "C" fn check_plan_toml(ptr: *const u8, len: usize) -> u64 {
    let report = match read_utf8(ptr, len) {
        Ok(src) => guarded(|| math_engine_schema::check_plan_toml(&src), refused_report),
        Err(e) => math_engine_schema::PackCheckReport {
            ok: false,
            schema_errors: vec![e],
            results: Vec::new(),
        },
    };
    write_output(serde_json::to_vec(&report).unwrap_or_default())
}

/// Evaluate one typed-DSL expression given JSON `{ expr, figure?, given?, show_as?, letters? }`.
#[no_mangle]
pub unsafe extern "C" fn eval_dsl(ptr: *const u8, len: usize) -> u64 {
    let resp = match read_utf8(ptr, len)
        .and_then(|s| serde_json::from_str::<EvalRequest>(&s).map_err(|e| format!("JSON error: {e}")))
    {
        Ok(req) => guarded(
            || match math_engine_core::assume::with_positive(
                req.letters
                    .iter()
                    .flatten()
                    .filter(|(_, kind)| kind.as_str() == "positive")
                    .filter_map(|(name, _)| name.chars().next().filter(|_| name.chars().count() == 1))
                    .collect(),
                || math_engine_dsl::run(&req.expr, req.figure.as_ref(), req.given.as_ref()),
            ) {
                Ok(out) => {
                    let formatted = out
                        .value
                        .format_as(req.show_as)
                        .unwrap_or_else(|_| out.value.to_string());
                    let latex = out.value.to_latex(req.show_as);
                    EvalResponse {
                        ok: true,
                        value: Some(out.value),
                        formatted: Some(formatted),
                        latex,
                        kept: out.kept,
                        error: None,
                    }
                }
                Err(e) => EvalResponse::refused(e.to_string()),
            },
            EvalResponse::refused,
        ),
        Err(e) => EvalResponse::refused(e),
    };
    write_output(serde_json::to_vec(&resp).unwrap_or_default())
}

#[derive(Deserialize)]
struct ProofRequest {
    steps: Vec<math_engine_core::ProofStep>,
    var: Option<char>,
}

/// Machine-verify a two-column algebraic proof. Input JSON: `{ steps: [{statement, reason}, ...], var?: "x" }`.
#[no_mangle]
pub unsafe extern "C" fn verify_proof(ptr: *const u8, len: usize) -> u64 {
    let report = match read_utf8(ptr, len)
        .and_then(|s| serde_json::from_str::<ProofRequest>(&s).map_err(|e| format!("JSON error: {e}")))
    {
        Ok(req) => guarded(
            || math_engine_core::verify_algebraic_proof(&req.steps, req.var.unwrap_or('x')),
            |why| math_engine_core::ProofReport { ok: false, errors: vec![why] },
        ),
        Err(e) => math_engine_core::ProofReport {
            ok: false,
            errors: vec![e],
        },
    };
    write_output(serde_json::to_vec(&report).unwrap_or_default())
}

/// Check a certificate against a separately supplied problem, or derive one.
/// Deserialize only the bounded steps. Never trust a serialized algebra value.
fn linear_report(text: &str) -> Result<JsonValue, math_engine_core::MathError> {
    use math_engine_core::{linear::{derive, Step}, MathError};
    let invalid = |why: &str| MathError::ParseError(why.into());
    if text.len() > 65536 {
        return Err(MathError::Overflow("linear request exceeds 64 KiB".into()));
    }
    let request: JsonValue = serde_json::from_str(text).map_err(|_| invalid("invalid linear request"))?;
    let statement = request.get("statement").and_then(JsonValue::as_str).ok_or_else(|| invalid("expected a statement"))?;
    let proof = request.get("derivation");
    let steps: Option<Vec<Step>> = proof.map(|d| {
        serde_json::from_value(d.get("steps").cloned().unwrap_or_default())
            .map_err(|_| invalid("expected a typed derivation"))
    }).transpose()?;
    let checked = derive(statement, steps.as_deref())?;
    let value = serde_json::to_value(&checked).map_err(|_| invalid("could not serialize the derivation"))?;
    if proof.is_some_and(|provided| provided != &value) {
        return Err(invalid("the derivation, result or ray does not belong to this statement"));
    }
    Ok(serde_json::json!({"ok":true,"derivation":value,"formatted":checked.answer.to_string()}))
}

/// Input {statement, derivation?}. Uses the same allocation contract as eval_dsl.
#[no_mangle]
pub unsafe extern "C" fn linear_problem(ptr: *const u8, len: usize) -> u64 {
    use math_engine_core::MathError;
    let report = read_utf8(ptr, len).map_err(MathError::ParseError)
        .and_then(|text| guarded(|| linear_report(&text), |why| Err(MathError::DomainError(why)))).unwrap_or_else(|error| {
            let status = match error {
                MathError::Overflow(_) => "limit",
                MathError::TypeError(_) => "unsupported",
                _ => "invalid",
            };
            serde_json::json!({"ok":false,"status":status,"error":error.to_string()})
        });
    write_output(serde_json::to_vec(&report).unwrap_or_default())
}

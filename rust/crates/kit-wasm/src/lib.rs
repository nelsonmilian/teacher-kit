use std::slice;

use serde::{Deserialize, Serialize};
use serde_json::Value as JsonValue;

#[derive(Deserialize)]
struct EvalRequest {
    expr: String,
    figure: Option<JsonValue>,
    given: Option<JsonValue>,
    show_as: Option<kit_math::ShowAs>,
    /// The letters said to be above zero while it runs, as { "x": "positive" }.
    letters: Option<std::collections::BTreeMap<String, String>>,
}

#[derive(Serialize)]
struct EvalResponse {
    ok: bool,
    value: Option<kit_math::Value>,
    formatted: Option<String>,
    latex: Option<String>,
    kept: kit_dsl::Kept,
    error: Option<String>,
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

#[no_mangle]
pub extern "C" fn kit_version() -> u64 {
    write_output(env!("CARGO_PKG_VERSION").as_bytes().to_vec())
}

/// Validate a pack TOML structurally (no DSL evaluation). Returns JSON `SchemaResponse`.
#[no_mangle]
pub unsafe extern "C" fn validate_pack_toml(ptr: *const u8, len: usize) -> u64 {
    let res = match read_utf8(ptr, len) {
        Ok(src) => match toml::from_str::<kit_schema::Pack>(&src) {
            Ok(pack) => {
                let errors = kit_schema::validate_pack_schema(&pack);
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
        Ok(src) => kit_schema::check_pack_toml(&src),
        Err(e) => kit_schema::PackCheckReport {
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
            match serde_json::from_value::<kit_schema::Pack>(val) {
                Ok(pack) => kit_schema::check_pack_with(&pack, lines.as_ref()),
                Err(e) => kit_schema::PackCheckReport {
                    ok: false,
                    schema_errors: vec![format!("Pack JSON schema error: {e}")],
                    results: Vec::new(),
                },
            }
        }
        Err(e) => kit_schema::PackCheckReport {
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
        Ok(src) => kit_schema::check_plan_toml(&src),
        Err(e) => kit_schema::PackCheckReport {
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
        Ok(req) => match kit_math::assume::with_positive(
            req.letters
                .iter()
                .flatten()
                .filter(|(_, kind)| kind.as_str() == "positive")
                .filter_map(|(name, _)| name.chars().next().filter(|_| name.chars().count() == 1))
                .collect(),
            || kit_dsl::run(&req.expr, req.figure.as_ref(), req.given.as_ref()),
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
            Err(e) => EvalResponse {
                ok: false,
                value: None,
                formatted: None,
                latex: None,
                kept: Default::default(),
                error: Some(e.to_string()),
            },
        },
        Err(e) => EvalResponse {
            ok: false,
            value: None,
            formatted: None,
            latex: None,
            kept: Default::default(),
            error: Some(e),
        },
    };
    write_output(serde_json::to_vec(&resp).unwrap_or_default())
}

#[derive(Deserialize)]
struct ProofRequest {
    steps: Vec<kit_math::ProofStep>,
    var: Option<char>,
}

/// Machine-verify a two-column algebraic proof. Input JSON: `{ steps: [{statement, reason}, ...], var?: "x" }`.
#[no_mangle]
pub unsafe extern "C" fn verify_proof(ptr: *const u8, len: usize) -> u64 {
    let report = match read_utf8(ptr, len)
        .and_then(|s| serde_json::from_str::<ProofRequest>(&s).map_err(|e| format!("JSON error: {e}")))
    {
        Ok(req) => kit_math::verify_algebraic_proof(&req.steps, req.var.unwrap_or('x')),
        Err(e) => kit_math::ProofReport {
            ok: false,
            errors: vec![e],
        },
    };
    write_output(serde_json::to_vec(&report).unwrap_or_default())
}

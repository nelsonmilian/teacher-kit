use std::slice;

use math_engine_grader::{EndpointRequest, EndpointResponse, GradeRequest, GradeResponse};

/// Allocate `len` bytes in WASM linear memory so host JS can pass UTF-8 JSON strings in.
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

/// Pack `(ptr, len)` into one `u64` (high 32 bits = ptr, low 32 bits = len).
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
pub extern "C" fn grader_version() -> u64 {
    write_output(env!("CARGO_PKG_VERSION").as_bytes().to_vec())
}

/// Grade one typed student response. Input JSON: `{ problem, typed, options? }`.
/// Returns JSON `{ "grade": "right" | "notYet" | ... | null }`.
#[no_mangle]
pub unsafe extern "C" fn grade_typed(ptr: *const u8, len: usize) -> u64 {
    let resp = match read_utf8(ptr, len).and_then(|s| {
        serde_json::from_str::<GradeRequest>(&s).map_err(|e| format!("JSON error: {e}"))
    }) {
        Ok(req) => math_engine_grader::grade_typed(&req),
        Err(_) => GradeResponse::none(),
    };
    write_output(serde_json::to_vec(&resp).unwrap_or_default())
}

/// Parse one number-line endpoint string into an exact rational and f64 value.
/// Input JSON: `{ text, numbers?, language? }`.
#[no_mangle]
pub unsafe extern "C" fn read_endpoint(ptr: *const u8, len: usize) -> u64 {
    let resp = match read_utf8(ptr, len).and_then(|s| {
        serde_json::from_str::<EndpointRequest>(&s).map_err(|e| format!("JSON error: {e}"))
    }) {
        Ok(req) => math_engine_grader::read_endpoint(&req),
        Err(_) => EndpointResponse {
            ok: false,
            value: None,
            exact: None,
        },
    };
    write_output(serde_json::to_vec(&resp).unwrap_or_default())
}

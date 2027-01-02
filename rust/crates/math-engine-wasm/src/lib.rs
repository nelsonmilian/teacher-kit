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
    #[serde(skip_serializing_if = "Vec::is_empty")]
    conditions: Vec<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    angles: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    interpreted: Option<String>,
    kept: math_engine_dsl::Kept,
    error: Option<String>,
}

impl EvalResponse {
    fn refused(error: String) -> Self {
        Self { ok: false, value: None, formatted: None, latex: None, conditions: Vec::new(), angles: None, interpreted: None, kept: Default::default(), error: Some(error) }
    }

    fn answer_full(
        value: math_engine_core::Value,
        kept: math_engine_dsl::Kept,
        show_as: Option<math_engine_core::ShowAs>,
        interpreted: Option<String>,
        angles: Option<String>,
    ) -> Self {
        let formatted = value.format_as(show_as).unwrap_or_else(|_| value.to_string());
        let latex = value.to_latex(show_as);
        let conditions = value.conditions();
        Self { ok: true, value: Some(value), formatted: Some(formatted), latex, conditions, angles, interpreted, kept, error: None }
    }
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

/// Validate and verify all typed-DSL checks in an already-loaded JSON pack (ignoring extra runtime metadata).
#[no_mangle]
pub unsafe extern "C" fn check_pack_json(ptr: *const u8, len: usize) -> u64 {
    let report = match read_utf8(ptr, len).and_then(|s| {
        serde_json::from_str::<serde_json::Value>(&s).map_err(|e| format!("JSON error: {e}"))
    }) {
        Ok(val) => {
            // Strip only known CLI and page-builder metadata before strict pack validation.
            match math_engine_schema::Pack::from_page_json(val) {
                Ok((pack, lines)) => guarded(|| math_engine_schema::check_pack_with(&pack, lines.as_ref()), refused_report),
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

/// Evaluate one typed-DSL expression given JSON `{ expr, figure?, given?, show_as?, letters? }`.
#[no_mangle]
pub unsafe extern "C" fn eval_dsl(ptr: *const u8, len: usize) -> u64 {
    let resp = match read_utf8(ptr, len) {
        Ok(text) => evaluated(&text),
        Err(e) => EvalResponse::refused(e),
    };
    write_output(serde_json::to_vec(&resp).unwrap_or_default())
}

/// One expression worked out and written, with the letters said to be above zero held so while it is worked out and
/// while it is written, as a pack's check is: √(x²) is x where x is above zero.
fn evaluated(request: &str) -> EvalResponse {
    let req = match serde_json::from_str::<EvalRequest>(request) {
        Ok(req) => req,
        Err(e) => return EvalResponse::refused(format!("JSON error: {e}")),
    };
    let positive = req
        .letters
        .iter()
        .flatten()
        .filter(|(_, kind)| kind.as_str() == "positive")
        .filter_map(|(name, _)| name.chars().next().filter(|_| name.chars().count() == 1))
        .collect();
    guarded(
        || {
            math_engine_core::assume::with_positive(positive, || {
                match math_engine_dsl::run(&req.expr, req.figure.as_ref(), req.given.as_ref()) {
                    Ok(out) => EvalResponse::answer_full(out.value, out.kept, req.show_as, None, out.angles),
                    Err(e) => EvalResponse::refused(e.to_string()),
                }
            })
        },
        EvalResponse::refused,
    )
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct MathRequest {
    expr: String,
    #[serde(default)]
    try_dsl: bool,
}

/// Standalone math has no pack bindings, assumptions or author privileges.
/// The interactive "try" command also accepts the existing DSL. Never retry
/// a domain, arithmetic, certification or resource error as a different task.
#[no_mangle]
pub unsafe extern "C" fn eval_math(ptr: *const u8, len: usize) -> u64 {
    let resp = guarded(|| {
        let req = read_utf8(ptr, len)
            .and_then(|s| serde_json::from_str::<MathRequest>(&s).map_err(|e| format!("JSON error: {e}")));
        let req = match req {
            Ok(req) => req,
            Err(e) => return EvalResponse::refused(e),
        };
        if req.try_dsl {
            match math_engine_dsl::model::try_eval(&req.expr) {
                Ok(out) => EvalResponse::answer_full(out.value, out.kept, None, out.interpreted, out.angles),
                Err(e) => EvalResponse::refused(e.to_string()),
            }
        } else {
            match math_engine_dsl::natural::evaluate(&req.expr) {
                Ok(value) => {
                    let angles = value.uses_symbolic_trig().then(|| {
                        "radians (symbolic/π/inverse trig uses radians; plain numeric trig uses degrees)".into()
                    });
                    EvalResponse::answer_full(value, Default::default(), None, None, angles)
                }
                Err(e) => EvalResponse::refused(e.to_string()),
            }
        }
    }, EvalResponse::refused);
    write_output(serde_json::to_vec(&resp).unwrap_or_default())
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct ChainRequest {
    start: String,
    steps: Vec<String>,
}

/// Compare a proposed chain with the caller's fixed first line. This is
/// value or solution-set equivalence, independent of two-column proof replay.
#[no_mangle]
pub unsafe extern "C" fn check_chain(ptr: *const u8, len: usize) -> u64 {
    use math_engine_dsl::natural::{check_chain, ChainReport};
    let report = guarded(
        || {
            let req = read_utf8(ptr, len)
                .and_then(|s| serde_json::from_str::<ChainRequest>(&s).map_err(|e| format!("JSON error: {e}")));
            match req {
                Ok(req) => check_chain(&req.start, &req.steps),
                Err(e) => ChainReport::refused(e),
            }
        },
        ChainReport::refused,
    );
    write_output(serde_json::to_vec(&report).unwrap_or_default())
}

#[derive(Deserialize)]
struct NumberMarksInput {
    #[serde(default)]
    decimal: String,
    #[serde(default)]
    thousands: String,
    #[serde(default)]
    digits: Option<Vec<String>>,
}

#[derive(Deserialize)]
struct TypedWrongRequest {
    text: String,
    marks: Option<NumberMarksInput>,
}

/// Check equations of numbers in a line of text. Input JSON: `{ text, marks? }`. Returns JSON array of strings.
#[no_mangle]
pub unsafe extern "C" fn typed_wrong(ptr: *const u8, len: usize) -> u64 {
    let notes = match read_utf8(ptr, len) {
        Ok(text) => typed_wrong_json(&text),
        Err(e) => vec![e],
    };
    write_output(serde_json::to_vec(&notes).unwrap_or_default())
}

fn typed_wrong_json(request: &str) -> Vec<String> {
    match serde_json::from_str::<TypedWrongRequest>(request) {
        Ok(req) => {
            let marks = req.marks.map(|m| math_engine_core::NumberMarks {
                decimal: m.decimal,
                thousands: m.thousands,
                digits: m.digits,
            });
            guarded(|| math_engine_dsl::typed_wrong(&req.text, marks.as_ref()), |why| vec![why])
        }
        Err(e) => vec![format!("JSON error: {e}")],
    }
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
    // A certificate is compared on its math, which is all it holds: any other key is refused.
    if proof.is_some_and(|provided| *provided != value) {
        return Err(invalid("the derivation, result or ray does not belong to this statement"));
    }
    Ok(serde_json::json!({"ok":true,"derivation":value,"formatted":checked.answer.to_string()}))
}

/// Input `{statement, derivation?}`. Uses the same allocation contract as eval_dsl.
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

const MAX_CERT_REQUEST_BYTES: usize = 262_144;

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct SturmRootsRequest {
    poly: String,
    certificate: Option<JsonValue>,
}

fn parse_univariate_poly(raw: &str) -> Result<math_engine_core::Poly, math_engine_core::MathError> {
    use math_engine_core::{MathError, Sparse, Value};
    if raw.trim().is_empty() {
        return Err(MathError::ParseError("expected a non-empty polynomial".into()));
    }
    if raw.len() > 4096 {
        return Err(MathError::Overflow("polynomial exceeds 4 KiB".into()));
    }
    let sparse = Sparse::read(raw)?;
    match sparse.into_value('x') {
        Value::Poly(p) => {
            if p.degree().unwrap_or(0) == 0 {
                Err(MathError::DomainError("An algebraic root requires a non-constant polynomial.".into()))
            } else {
                Ok(p)
            }
        }
        Value::Rational(_) => Err(MathError::DomainError("An algebraic root requires a non-constant polynomial.".into())),
        _ => Err(MathError::TypeError("Sturm root certificate requires a univariate polynomial.".into())),
    }
}

fn sturm_roots_report(text: &str) -> Result<JsonValue, math_engine_core::MathError> {
    use math_engine_core::{certify_real_roots, MathError, Poly, SturmRootCertificate, Value};
    if text.len() > MAX_CERT_REQUEST_BYTES {
        return Err(MathError::Overflow("sturm_roots request exceeds 256 KiB".into()));
    }
    let req: SturmRootsRequest = serde_json::from_str(text)
        .map_err(|e| MathError::ParseError(format!("invalid sturm_roots request: {e}")))?;
    let expected_poly = parse_univariate_poly(&req.poly)?;
    let (cert, replayed) = match req.certificate {
        Some(cert_val) => {
            let cert: SturmRootCertificate = serde_json::from_value(cert_val)
                .map_err(|e| MathError::DomainError(format!("invalid Sturm certificate: {e}")))?;
            if !Poly::check_poly_equal(cert.value().poly(), &expected_poly) {
                return Err(MathError::DomainError(
                    "certificate polynomial does not match requested polynomial".into(),
                ));
            }
            (cert, true)
        }
        None => (certify_real_roots(&expected_poly)?, false),
    };
    let cert_json = serde_json::to_value(&cert)
        .map_err(|e| MathError::ParseError(format!("could not serialize certificate: {e}")))?;
    let root_set = Value::Set(cert.value().roots().to_vec());
    let formatted = root_set.format_as(None).unwrap_or_else(|_| root_set.to_string());
    Ok(serde_json::json!({
        "ok": true,
        "replayed": replayed,
        "family": cert.family(),
        "version": cert.version(),
        "checker": cert.checker(),
        "poly": cert.value().poly().to_string(),
        "roots": cert.value().roots(),
        "formatted": formatted,
        "certificate": cert_json,
    }))
}

/// Derive or independently replay a Sturm real-root isolation certificate.
#[no_mangle]
pub unsafe extern "C" fn sturm_roots(ptr: *const u8, len: usize) -> u64 {
    use math_engine_core::MathError;
    let report = if len > MAX_CERT_REQUEST_BYTES {
        Err(MathError::Overflow("sturm_roots request exceeds 256 KiB".into()))
    } else {
        read_utf8(ptr, len)
            .map_err(MathError::ParseError)
            .and_then(|text| {
                guarded(|| sturm_roots_report(&text), |why| Err(MathError::DomainError(why)))
            })
    }
    .unwrap_or_else(|error| {
        let status = match error {
            MathError::Overflow(_) => "limit",
            MathError::TypeError(_) => "unsupported",
            _ => "invalid",
        };
        serde_json::json!({"ok": false, "status": status, "error": error.to_string()})
    });
    write_output(serde_json::to_vec(&report).unwrap_or_default())
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct StepChainRequest {
    task: math_engine_core::FrozenTask,
    certificate: Option<JsonValue>,
}

fn step_chain_report(text: &str) -> Result<JsonValue, math_engine_core::MathError> {
    use math_engine_core::{certify_linear_step_chain, MathError, StepChainCertificate};
    if text.len() > MAX_CERT_REQUEST_BYTES {
        return Err(MathError::Overflow("step_chain request exceeds 256 KiB".into()));
    }
    let req: StepChainRequest = serde_json::from_str(text)
        .map_err(|e| MathError::ParseError(format!("invalid step_chain request: {e}")))?;
    let (cert, replayed) = match req.certificate {
        Some(cert_val) => {
            let cert: StepChainCertificate = serde_json::from_value(cert_val)
                .map_err(|e| MathError::DomainError(format!("invalid step-chain certificate: {e}")))?;
            cert.value().check_task_binding(&req.task)?;
            (cert, true)
        }
        None => (certify_linear_step_chain(req.task)?, false),
    };
    let cert_json = serde_json::to_value(&cert)
        .map_err(|e| MathError::ParseError(format!("could not serialize certificate: {e}")))?;
    let v = cert.value();
    Ok(serde_json::json!({
        "ok": true,
        "replayed": replayed,
        "family": cert.family(),
        "version": cert.version(),
        "checker": cert.checker(),
        "task": v.task(),
        "resolved_statement": v.resolved_statement(),
        "variable": v.variable().to_string(),
        "steps": v.steps(),
        "answer": v.answer(),
        "formatted": v.formatted_answer(),
        "answer_box": v.answer_box(),
        "outcome": v.outcome(),
        "shade": v.shade(),
        "substitution_check": v.substitution_check(),
        "sign_reversals": v.sign_reversals(),
        "certificate": cert_json,
    }))
}

/// Derive or independently replay an Order-1 product-neutral linear step-chain certificate.
#[no_mangle]
pub unsafe extern "C" fn step_chain(ptr: *const u8, len: usize) -> u64 {
    use math_engine_core::MathError;
    let report = if len > MAX_CERT_REQUEST_BYTES {
        Err(MathError::Overflow("step_chain request exceeds 256 KiB".into()))
    } else {
        read_utf8(ptr, len)
            .map_err(MathError::ParseError)
            .and_then(|text| {
                guarded(|| step_chain_report(&text), |why| Err(MathError::DomainError(why)))
            })
    }
    .unwrap_or_else(|error| {
        let status = match error {
            MathError::Overflow(_) => "limit",
            MathError::TypeError(_) => "unsupported",
            _ => "invalid",
        };
        serde_json::json!({"ok": false, "status": status, "error": error.to_string()})
    });
    write_output(serde_json::to_vec(&report).unwrap_or_default())
}

/// Input `{ op, ... }`: plot number parsing, labels, step/ratio labels, angles, unit circle, and sign charts.
#[no_mangle]
pub unsafe extern "C" fn plot_value(ptr: *const u8, len: usize) -> u64 {
    use math_engine_core::expression::plot::{handle, PlotRequest, PlotResponse};
    let report = match read_utf8(ptr, len)
        .and_then(|s| serde_json::from_str::<PlotRequest>(&s).map_err(|e| format!("JSON error: {e}")))
    {
        Ok(req) => guarded(
            || handle(req),
            |why| PlotResponse::Err { ok: false, error: why },
        ),
        Err(e) => PlotResponse::Err { ok: false, error: e },
    };
    write_output(serde_json::to_vec(&report).unwrap_or_default())
}

#[cfg(test)]
mod tests {
    use super::{evaluated, linear_report};
    use serde_json::json;

    #[test]
    fn a_certificate_is_compared_on_its_math() {
        let fresh = linear_report(r#"{"statement":"3x+2=5"}"#).unwrap();
        let check = |derivation: &serde_json::Value| {
            linear_report(&json!({"statement": "3x+2=5", "derivation": derivation}).to_string())
        };
        assert!(check(&fresh["derivation"]).is_ok());
        // The code of a standard is not part of the math, and a certificate holding one is refused.
        for code in [json!("MA.7.AR.2.2"), json!(null)] {
            let mut old = fresh["derivation"].clone();
            old["benchmark"] = code;
            assert!(check(&old).is_err());
        }
        let mut changed = fresh["derivation"].clone();
        changed["steps"][1]["after"][2] = json!("2");
        assert!(check(&changed).is_err());
        let mut extra = fresh["derivation"].clone();
        extra["family"] = json!("two_step");
        assert!(check(&extra).is_err());
        for bad in [json!(null), json!({}), json!({"steps": null}), json!({"steps": []})] {
            assert!(check(&bad).is_err(), "expected empty/null derivation rejected: {bad}");
        }
    }

    #[test]
    fn a_letter_said_to_be_above_zero_is_held_so_where_the_value_is_written() {
        // √(x²) is |x| for any x, and x where x is above zero, as a pack with letters = { x = "positive" } prints it.
        let any = evaluated(r#"{"expr":"sqrt(P(\"x\")^2)"}"#);
        assert_eq!(any.latex.as_deref(), Some("|x|"));
        let above = evaluated(r#"{"expr":"sqrt(P(\"x\")^2)","letters":{"x":"positive"}}"#);
        assert_eq!(above.latex.as_deref(), Some("x"));
        assert_eq!(above.formatted.as_deref(), Some("x"));
    }

    #[test]
    fn an_infinite_limit_is_written_in_latex() {
        let up = evaluated(r#"{"expr":"limit(1/P(\"x\")^2, 0)"}"#);
        assert_eq!(up.latex.as_deref(), Some(r"\infty"));
        let down = evaluated(r#"{"expr":"limit(-1/P(\"x\")^2, 0)"}"#);
        assert_eq!(down.latex.as_deref(), Some(r"-\infty"));
    }

    #[test]
    fn typed_wrong_checks_arithmetic_rounding_and_comma_marks() {
        use super::typed_wrong_json;
        assert_eq!(typed_wrong_json(r#"{"text":"3 × 6 = 15."}"#), vec!["3 × 6 = 15, where 3 × 6 is 18"]);
        assert!(typed_wrong_json(r#"{"text":"1/3 = 0.33"}"#)[0].contains("rounded number is written with ≈"));
        assert!(typed_wrong_json(r#"{"text":"2,5 + 2,5 = 5","marks":{"decimal":",","thousands":"."}}"#).is_empty());
        assert_eq!(typed_wrong_json(r#"{"text":"2,5 + 2,5 = 6","marks":{"decimal":",","thousands":"."}}"#).len(), 1);
    }

    #[test]
    fn plot_value_handles_exact_requests_and_errors() {
        use math_engine_core::expression::plot::{handle, PlotRequest};
        let req: PlotRequest = serde_json::from_str(r#"{"op":"unit","value":"150°"}"#).unwrap();
        let val = serde_json::to_value(handle(req)).unwrap();
        assert_eq!(val["ok"], true);
        assert_eq!(val["cos"], "-√3/2");
        assert_eq!(val["sin"], "1/2");
        let bad: PlotRequest = serde_json::from_str(r#"{"op":"number","value":9007199254740992}"#).unwrap();
        let bad_val = serde_json::to_value(handle(bad)).unwrap();
        assert_eq!(bad_val["ok"], false);
        assert!(bad_val["error"].as_str().unwrap().contains("safe JavaScript integer"));
    }

    #[test]
    fn sturm_roots_derives_replays_and_rejects_tampered_certificates() {
        use super::sturm_roots_report;
        let fresh = sturm_roots_report(r#"{"poly":"x^3 - 3x + 1"}"#).unwrap();
        assert_eq!(fresh["ok"], true);
        assert_eq!(fresh["replayed"], false);
        assert_eq!(fresh["family"], "algebraic_roots.sturm.v1");
        assert_eq!(fresh["roots"].as_array().unwrap().len(), 3);

        let replayed = sturm_roots_report(
            &json!({"poly": "x^3 - 3x + 1", "certificate": fresh["certificate"]}).to_string(),
        )
        .unwrap();
        assert_eq!(replayed["ok"], true);
        assert_eq!(replayed["replayed"], true);
        assert_eq!(replayed["roots"], fresh["roots"]);

        // Altered caller polynomial must refuse.
        let wrong_poly = sturm_roots_report(
            &json!({"poly": "x^3 - 3x + 2", "certificate": fresh["certificate"]}).to_string(),
        );
        assert!(wrong_poly.is_err());

        // Missing caller polynomial must refuse on replay.
        let missing_poly = sturm_roots_report(
            &json!({"certificate": fresh["certificate"]}).to_string(),
        );
        assert!(missing_poly.is_err());

        // Tampered certificate (missing interval) must refuse.
        let mut missing = fresh["certificate"].clone();
        missing["witness"]["intervals"].as_array_mut().unwrap().pop();
        let bad = sturm_roots_report(
            &json!({"poly": "x^3 - 3x + 1", "certificate": missing}).to_string(),
        );
        assert!(bad.is_err());
    }

    #[test]
    fn step_chain_derives_replays_and_rejects_tampered_certificates() {
        use super::step_chain_report;
        let task = json!({
            "task_id": "u1-neg-ineq-1",
            "statement": "-2x + 6 <= {given.rhs}",
            "givens": { "rhs": "10" },
            "assumptions": ["x is a real number"],
            "requested_form": "isolated"
        });
        let fresh = step_chain_report(&json!({"task": task}).to_string()).unwrap();
        assert_eq!(fresh["ok"], true);
        assert_eq!(fresh["replayed"], false);
        assert_eq!(fresh["family"], "step_chains.linear.v1");
        assert_eq!(fresh["formatted"], "x ≥ -2");

        let replayed = step_chain_report(
            &json!({"task": task, "certificate": fresh["certificate"]}).to_string(),
        )
        .unwrap();
        assert_eq!(replayed["ok"], true);
        assert_eq!(replayed["replayed"], true);

        // Substituted task must refuse.
        let mut bad_task = task.clone();
        bad_task["givens"]["rhs"] = json!("12");
        assert!(step_chain_report(
            &json!({"task": bad_task, "certificate": fresh["certificate"]}).to_string()
        )
        .is_err());

        // Swapped steps must refuse.
        let mut swapped = fresh["certificate"].clone();
        swapped["witness"]["steps"].as_array_mut().unwrap().swap(0, 1);
        assert!(step_chain_report(
            &json!({"task": task, "certificate": swapped}).to_string()
        )
        .is_err());

        // Missing caller task must refuse on replay.
        assert!(step_chain_report(
            &json!({"certificate": fresh["certificate"]}).to_string()
        )
        .is_err());

        // Unsupported domain assumption (e.g. x < 0) must refuse.
        let mut narrow_task = task.clone();
        narrow_task["assumptions"] = json!(["x < 0"]);
        assert!(step_chain_report(&json!({"task": narrow_task}).to_string()).is_err());

        // Incompatible requested_form must refuse.
        let mut bad_form = task.clone();
        bad_form["statement"] = json!("3x + 2 = 5");
        bad_form["requested_form"] = json!("all_or_none");
        assert!(step_chain_report(&json!({"task": bad_form}).to_string()).is_err());

        // Split-digit whitespace in displayed_after must refuse.
        let mut split_task = json!({
            "task_id": "split-check",
            "statement": "4t = 12",
            "givens": {},
            "assumptions": ["t is a real number"],
            "requested_form": "isolated"
        });
        let split_fresh = step_chain_report(&json!({"task": split_task}).to_string()).unwrap();
        let mut split_cert = split_fresh["certificate"].clone();
        split_cert["witness"]["steps"][0]["displayed_after"] = json!("t = 1 2");
        assert!(step_chain_report(
            &json!({"task": split_task, "certificate": split_cert}).to_string()
        )
        .is_err());
        split_task["task_id"] = json!("split-check-2");
        let _ = split_task;

        // Altered rendered sign must refuse.
        let mut altered_sign = fresh["certificate"].clone();
        let last = altered_sign["witness"]["steps"].as_array_mut().unwrap().last_mut().unwrap();
        last["displayed_after"] = json!("x <= -2");
        assert!(step_chain_report(
            &json!({"task": task, "certificate": altered_sign}).to_string()
        )
        .is_err());
    }
}

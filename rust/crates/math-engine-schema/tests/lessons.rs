//! A generated lesson is admitted for the math it can show. What a pack cites never reaches the engine: a field that
//! cites is refused by name, so a lesson's answer, words, hints, solution and certificate are its math's alone.

use math_engine_schema::{check_pack, Pack};
use serde_json::{json, Value};

fn lesson_pack(math: Value, top: Value) -> Pack {
    let mut whole = json!({"checker": "dsl", "langs": ["en", "es"],
        "problem": [{"id": "lesson", "level": "practice", "form": "direct", "math": math}]});
    for (k, v) in top.as_object().unwrap() {
        whole[k] = v.clone();
    }
    Pack::from_loaded_json(whole).expect("a pack")
}

/// The fields a checked lesson gives back: the lesson, its certificate and its answer.
fn checked(math: Value, top: Value) -> Result<Value, String> {
    let report = check_pack(&lesson_pack(math, top));
    let result = report.results.into_iter().next().ok_or(report.schema_errors.join(". "))?;
    if !result.ok {
        return Err(result.errors.join(". "));
    }
    Ok(json!({"lesson": result.lesson, "derivation": result.derivation, "computed": result.computed}))
}

#[test]
fn a_one_step_equation_is_a_lesson_with_no_citation() {
    let out = checked(json!({"operation": "isolate", "statement": "x + 2 = 5"}), json!({})).unwrap();
    assert_eq!(out["computed"], "x = 3");
    assert_eq!(out["derivation"]["steps"][0]["rule"], "subtract");
    assert_eq!(out["lesson"]["text"]["en"], r"Solve \(x + 2 = 5\). Leave \(x\) alone.");
    let keys: Vec<_> = out["derivation"].as_object().unwrap().keys().cloned().collect();
    assert_eq!(keys, ["answer", "input", "outcome", "shade", "steps", "variable"]);
    // Nothing is left to teach when the unknown is alone or cancels without a step to show.
    for statement in ["x = 3", "5 < x", "x = x + 1", "0x = 0"] {
        let why = checked(json!({"operation": "isolate", "statement": statement}), json!({})).unwrap_err();
        assert!(why.contains("no step to teach"), "{statement}: {why}");
    }
}

#[test]
fn a_two_step_inequality_without_a_graph_still_computes() {
    let math = |graph: bool| json!({"operation": "isolate", "statement": "1/2>=-2/3*(x-1)", "graph": graph});
    let plain = checked(math(false), json!({})).unwrap();
    let drawn = checked(math(true), json!({})).unwrap();
    assert_eq!(plain["computed"], drawn["computed"]);
    assert_eq!(plain["derivation"], drawn["derivation"]);
    assert_eq!(plain["derivation"]["shade"], json!(["1/4", "right", "closed"]));
    assert!(plain["lesson"].get("key_figure").is_none());
    assert_eq!(drawn["lesson"]["key_figure"]["shade"], json!([["1/4", "right", "closed"]]));
    assert!(!plain["lesson"]["text"]["en"].as_str().unwrap().contains("number line"));
}

#[test]
fn what_a_pack_cites_is_refused_by_name_and_never_read() {
    let lesson = json!({"operation": "isolate", "statement": "x + 2 = 5"});
    let pack = |top: Value, math: Value| {
        let mut whole = json!({"checker": "dsl", "langs": ["en", "es"],
            "problem": [{"id": "lesson", "level": "practice", "form": "direct", "math": math}]});
        for (k, v) in top.as_object().unwrap() {
            whole[k] = v.clone();
        }
        Pack::from_loaded_json(whole).map(|_| ()).map_err(|e| e.to_string())
    };
    assert!(pack(json!({}), lesson.clone()).is_ok());
    for (top, field) in [
        (json!({"benchmarks": ["MA.8.AR.2.1"]}), "benchmarks"),
        (json!({"practices": ["MA.K12.MTR.1.1"]}), "practices"),
        (json!({"standard": [{"from": "California", "text": "Solve equations."}]}), "standard"),
        (json!({"cite": {"us-fl.best-math-2025": ["MA.8.AR.2.1"]}}), "cite"),
        (json!({"format_version": 2}), "format_version"),
    ] {
        let said = pack(top, lesson.clone()).unwrap_err();
        assert!(said.contains(field), "{field}: {said}");
    }
    let mut coded = lesson.clone();
    coded["benchmark"] = json!("MA.6.NSO.1.1");
    assert!(pack(json!({}), coded).unwrap_err().contains("benchmark"));
}

#[test]
fn the_prompt_and_the_graph_follow_the_math_the_lesson_can_show() {
    for (math, because) in [
        (json!({"operation": "isolate", "statement": "3x+2=5x+6", "prompt": "words"}), "both sides or repeated"),
        (json!({"operation": "isolate", "statement": "3x+2<5", "prompt": "tickets"}), "require an equation"),
        (json!({"operation": "isolate", "statement": "x + 2 = 5", "graph": true}), "requires an inequality"),
        (json!({"operation": "isolate", "statement": "x + 2 = 5", "domain": "integer"}), "requires x real"),
    ] {
        let why = checked(math.clone(), json!({})).unwrap_err();
        assert!(why.contains(because), "{math}: {why}");
    }
}


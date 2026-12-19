//! A generated lesson is admitted for the math it can show. What a pack cites, in any field an older format
//! version has, never changes its answer, words, hints, solution or certificate, and the engine never reads it.

use math_engine_schema::{check_pack, check_pack_toml, check_plan_toml, from_toml, Pack};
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
fn what_a_lesson_is_for_never_changes_it() {
    let lessons = [
        json!({"operation": "isolate", "statement": "x + 2 = 5"}),
        json!({"operation": "isolate", "statement": "3x+5=23", "prompt": "tickets"}),
        json!({"operation": "isolate", "statement": "3x+2=5x+6"}),
        json!({"operation": "isolate", "statement": "2(x+1)=2x+2"}),
        json!({"operation": "isolate", "statement": "14>15-x", "prompt": "words", "graph": true}),
        json!({"operation": "isolate", "statement": "1/2>=-2/3*(x-1)", "graph": true}),
        json!({"operation": "power_roots", "statement": "x^2=12"}),
    ];
    // Format version 1's citations, a code from any framework, or one that names some other lesson.
    let cited = [
        json!({"benchmarks": ["MA.8.AR.2.1"], "practices": ["MA.K12.MTR.1.1"]}),
        json!({"benchmarks": ["7.EE.4a"], "standard": [{"from": "California", "text": "Solve equations."}]}),
    ];
    for math in lessons {
        let plain = checked(math.clone(), json!({})).unwrap();
        for top in &cited {
            let mut coded = math.clone();
            coded["benchmark"] = json!("MA.6.NSO.1.1");
            assert_eq!(checked(coded, top.clone()).unwrap(), plain, "{math}");
        }
    }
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

const PACK: &str = r#"
checker = "dsl"
benchmarks = ["MA.7.AR.2.1"]

[[problem]]
id = "lesson"
level = "practice"
form = "direct"
math = { operation = "isolate", statement = "x + 2 = 5", benchmark = "MA.7.AR.2.2" }
"#;

const PLAN: &str = r#"
benchmarks = ["MA.7.AR.2.1"]
who = "a class of 7th graders"
minutes = 30
method = "worked examples"
title = { en = "One step" }
goal = { en = "Solve an equation in one step." }
success = { en = ["Solves x + 2 = 5."] }
"#;

#[test]
fn the_toml_readers_take_format_version_1_and_name_a_later_one() {
    assert!(check_pack_toml(PACK).ok);
    assert!(check_pack_toml(&format!("format_version = 1\n{PACK}")).ok);
    let v2 = format!("format_version = 2\n{}", PACK.replace("benchmarks = [\"MA.7.AR.2.1\"]", ""));
    let report = check_pack_toml(&v2);
    assert!(!report.ok);
    assert_eq!(report.schema_errors.len(), 1);
    assert!(report.schema_errors[0].contains("format_version = 2"), "{:?}", report.schema_errors);
    assert!(report.schema_errors[0].contains("format version 1 only"));
    assert!(report.schema_errors[0].contains("src/pack_file.py"));
    assert!(from_toml::<Pack>(&v2, "TOML").unwrap_err().contains("format version 1 only"));
    assert!(from_toml::<Pack>(PACK, "TOML").is_ok());
    // An error in a version 1 file still says where it is.
    let wrong = from_toml::<Pack>("checker = \"dsl\"\nunknown = 1\n", "TOML").unwrap_err();
    assert!(wrong.starts_with("TOML schema error") && wrong.contains("line 2"), "{wrong}");

    assert!(check_plan_toml(PLAN).ok, "{:?}", check_plan_toml(PLAN).schema_errors);
    let report = check_plan_toml(&format!("format_version = 2\n{PLAN}"));
    assert!(!report.ok && report.schema_errors[0].contains("format version 1 only"));
}

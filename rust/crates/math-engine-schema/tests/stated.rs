//! What a problem says of its answer counts in how the stated answer is read: where its answers come in no order
//! (`response = { kind = "set" }`), a list is stated in any order, each item once; elsewhere a list keeps its order.

use math_engine_schema::{check_pack, ItemCheckResult, Pack};
use serde_json::{json, Value};

fn result(problem: Value) -> ItemCheckResult {
    let mut p = json!({"id": "p1", "text": {"en": "Find the turning points of x^3 - 3x^2 - 9x + 4."}});
    for (k, v) in problem.as_object().unwrap() {
        p[k] = v.clone();
    }
    let pack: Pack = serde_json::from_value(json!({"problem": [p]})).expect("a pack");
    let report = check_pack(&pack);
    assert!(report.schema_errors.is_empty(), "{:?}", report.schema_errors);
    report.results.into_iter().next().unwrap()
}

#[track_caller]
fn states(response: Option<Value>, answer: &str, ok: bool) {
    let mut problem = json!({"check": "P(1, -3, -9, 4).turningPoints()", "answer": answer, "show_as": "math"});
    if let Some(r) = response {
        problem["response"] = r;
    }
    let r = result(problem);
    assert_eq!(r.ok, ok, "{answer}: {:?}", r.errors);
    if !ok {
        assert!(r.errors.iter().any(|e| e.contains("The pack states")), "{answer}: {:?}", r.errors);
    }
}

#[test]
fn answers_in_no_order_are_stated_in_any_order_each_once() {
    let set = || Some(json!({"kind": "set"}));
    states(set(), "(3, -23), (-1, 9)", true);
    states(set(), "(-1, 9), (3, -23)", true);
    states(set(), "(9, -1), (3, -23)", false);
    states(set(), "(3, -23)", false);
    states(set(), "(3, -23), (-1, 9), (3, -23)", false);
}

#[test]
fn a_list_keeps_its_order_where_the_problem_says_none() {
    states(None, "(-1, 9), (3, -23)", true);
    states(None, "(3, -23), (-1, 9)", false);
}

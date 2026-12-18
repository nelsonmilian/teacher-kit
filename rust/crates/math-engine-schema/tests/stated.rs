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

fn ok_as_math(check: &str, answer: &str) -> ItemCheckResult {
    let p = json!({"id": "p1", "text": {"en": "Write it with the sign, using 6, 2 and 3."}, "check": check, "answer": answer, "show_as": "math"});
    let pack: Pack = serde_json::from_value(json!({"problem": [p]})).expect("a pack");
    check_pack(&pack).results.into_iter().next().unwrap()
}

#[test]
fn math_a_check_writes_as_text_is_read_as_latex_sets_it() {
    for (check, right, wrong) in [
        (r#"join(["f(x) \\to ", 6 / 2], "")"#, vec![r"f(x) \to 3", r"f(x) \rightarrow 3", "f(x) → 3", "f(x)->3"], vec![r"f(x) \to 2", r"f(x) \leftarrow 3"]),
        (r#"join(["x \\ge ", 6 / 2], "")"#, vec![r"x \geq 3", "x >= 3", "x ≥ 3", r"x\ge3"], vec![r"x \le 3", "x > 3"]),
        (r#"join(["2 \\cdot ", 6 / 2], "")"#, vec![r"2 \times 3", "2 × 3", "2 · 3"], vec![r"2 + 3", r"3 \cdot 2"]),
    ] {
        for answer in right {
            let r = ok_as_math(check, answer);
            assert!(r.errors.is_empty(), "{answer}: {:?}", r.errors);
        }
        for answer in wrong {
            let r = ok_as_math(check, answer);
            assert!(r.errors.iter().any(|e| e.contains("The pack states")), "{answer}: {:?}", r.errors);
        }
    }
}

#[test]
fn what_a_letter_has_below_it_is_part_of_its_name_and_no_number_written() {
    use math_engine_schema::stated::written_in;
    assert!(written_in(r#"Equation(P("a_n"), P("a_{n-7}") + P("a_{17}") + P("x_{3}"))"#).is_empty());
    assert_eq!(written_in(r#"P("a_{n-1}") + 5"#), vec!["5".to_string()]);
    // Below a word a number is a number: the limit's 3, the log's base 3.
    assert_eq!(written_in(r"\lim_{x \to 3} f(x)"), vec!["3".to_string()]);
    assert_eq!(written_in(r"\log_{3} 81"), vec!["3".to_string(), "81".to_string()]);
    // A pack whose rule reaches terms back writes no number of its own in their names.
    let p = json!({"id": "p1", "text": {"en": "Each term is the sum of two terms further back. Write the rule."}, "check": r#"Equation(P("a_n"), P("a_{n-3}") + P("a_{n-7}"))"#, "answer": "a_n = a_{n-3} + a_{n-7}", "show_as": "math"});
    let pack: Pack = serde_json::from_value(json!({"problem": [p]})).expect("a pack");
    let r = check_pack(&pack).results.into_iter().next().unwrap();
    assert!(r.ok && r.doubts.is_empty(), "{:?} {:?}", r.errors, r.doubts);
}

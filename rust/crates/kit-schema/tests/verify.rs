//! A pack passes only when every answer was worked out: the cases the parity and language sweeps of 2026-12-11
//! found the DSL path passing where the page engine refuses or doubts, each as a small pack.

use kit_schema::{check_pack, ItemCheckResult, Pack};
use serde_json::{json, Value};

/// A one-problem pack in English: 6 rows of 7 chairs, and the problem's own fields on top.
fn pack(problem: Value) -> Pack {
    pack_with(json!({}), problem)
}

fn pack_with(top: Value, problem: Value) -> Pack {
    let mut p = json!({
        "id": "p1",
        "text": {"en": "A hall has 6 rows of 7 chairs. How many chairs are there?"},
        "answer": "42",
        "check": "given.rows * given.per_row",
        "given": {"rows": 6, "per_row": 7}
    });
    for (k, v) in problem.as_object().unwrap() {
        if v.is_null() {
            p.as_object_mut().unwrap().remove(k);
        } else {
            p[k] = v.clone();
        }
    }
    let mut whole = json!({"problem": [p]});
    for (k, v) in top.as_object().unwrap() {
        whole[k] = v.clone();
    }
    serde_json::from_value(whole).expect("a pack")
}

fn result(pack: &Pack) -> ItemCheckResult {
    let report = check_pack(pack);
    assert!(report.schema_errors.is_empty(), "{:?}", report.schema_errors);
    report.results.into_iter().next().unwrap()
}

#[track_caller]
fn fails(problem: Value, because: &str) {
    fails_in(pack(problem), because);
}

#[track_caller]
fn fails_in(pack: Pack, because: &str) {
    let r = result(&pack);
    assert!(!r.ok, "passed where it should fail for {because:?}: {r:?}");
    assert!(r.errors.iter().any(|e| e.contains(because)), "failed, but not for {because:?}: {:?}", r.errors);
}

#[track_caller]
fn doubted(problem: Value, because: &str) {
    let r = result(&pack(problem));
    assert!(r.ok, "failed where it should only be doubted: {:?}", r.errors);
    assert!(r.doubts.iter().any(|d| d.contains(because)), "not doubted for {because:?}: {:?}", r.doubts);
}

#[track_caller]
fn passes(pack: Pack) {
    let r = result(&pack);
    assert!(r.ok && r.doubts.is_empty(), "errors {:?}, doubts {:?}", r.errors, r.doubts);
}

#[test]
fn a_worked_check_passes() {
    passes(pack(json!({})));
    passes(pack(json!({"check": "let rows = given.rows\nrows * given.per_row", "cross_check": "sum([given.per_row, given.per_row, given.per_row, given.per_row, given.per_row, given.per_row])"})));
}

#[test]
fn an_answer_written_down_fails_however_it_is_dressed() {
    for code in [
        "42",
        "42 * 1",
        "0 + 42",
        "given.rows * 0 + 42",
        "if true { 42 } else { given.rows }",
        "keep(\"total\", 42)",
        "F(42, 1)",
    ] {
        let r = result(&pack(json!({"check": code})));
        assert!(
            r.errors.iter().any(|e| e.contains("only writes the answer down")),
            "{code:?} was not refused: {:?} {:?}",
            r.errors,
            r.doubts
        );
    }
    fails(json!({"check": "let t = keep(\"t\", given.rows * given.per_row)\n42"}), "returns something else");
    fails(json!({"cross_check": "42"}), "cross_check only writes the answer down");
}

#[test]
fn numbers_the_problem_does_not_state_are_doubted() {
    doubted(json!({"check": "40 + 2"}), "check uses 40");
    doubted(json!({"check": "max(42, given.rows)"}), "check uses 42");
    doubted(json!({"cross_check": "given.rows * 5 + 12"}), "cross_check uses 5, 12");
    doubted(json!({"trap": "given.rows + 9"}), "trap uses 9");
    // Facts marked known, list places, counting numbers and the problem's own numbers are not doubted.
    passes(pack(json!({"check": "given.rows * known(60) / known(60) * given.per_row"})));
    passes(pack(json!({"check": "[given.rows, given.per_row][0] * [given.rows, given.per_row][1]"})));
    passes(pack(json!({"check": "prod(range(given.per_row, 8)) * given.rows"})));
}

#[test]
fn a_problem_asking_for_its_own_number_in_another_form_may_hand_it_back() {
    passes(pack(json!({
        "text": {"en": "Write 0.75 as a fraction."},
        "answer": "3/4",
        "check": "0.75",
        "given": null
    })));
    fails(
        json!({"text": {"en": "Write 0.75 as a fraction."}, "answer": "0.75", "check": "0.75", "given": null}),
        "only writes the answer down",
    );
}

#[test]
fn cross_check_must_be_another_way() {
    fails(json!({"cross_check": "let r = given.rows\nr * given.per_row", "check": "let rows = given.rows\nrows * given.per_row"}), "repeats check");
    fails(json!({"text": {"en": "What is 6 times 7?"}, "check": "6 * 7", "cross_check": "7 * 6", "given": null}), "repeats check");
    fails(
        json!({
            "check": "keep(\"half\", given.rows / 2)\ngiven.rows * given.per_row",
            "cross_check": "keep(\"half\", given.per_row / 2)\ngiven.per_row * given.rows"
        }),
        "check keeps half = 3 but cross_check keeps half = 7/2",
    );
}

#[test]
fn traps_lead_somewhere_else_and_are_worked_out() {
    fails(json!({"trap": "given.rows * given.per_row"}), "gives the right answer");
    fails(
        json!({"trap": [{"gives": "given.rows + given.per_row"}, {"gives": "given.per_row + given.rows"}]}),
        "trap 1 and trap 2 both give 13",
    );
    fails(json!({"trap": "13"}), "only writes the wrong answer down");
    // A trap that reads a number off the problem, as a student with the gap would, is worked out.
    passes(pack(json!({"trap": "7"})));
}

#[test]
fn the_answer_is_stated_the_way_the_key_prints_it() {
    fails(json!({"answer": "84/2"}), "not in lowest terms");
    fails(
        json!({"text": {"en": "6 of 8 seats are full. What part is full?"}, "answer": "75", "show_as": "percent", "check": "given.full / given.seats", "given": {"full": 6, "seats": 8}}),
        "prints as 7500%",
    );
    fails(
        json!({"text": {"en": "A square has area 8. How long is a side?"}, "answer": "2\\sqrt{2}", "check": "sqrt(given.area)", "given": {"area": 8}}),
        "show_as = \"math\"",
    );
    passes(pack(json!({"text": {"en": "A square has area 8. How long is a side?"}, "answer": "2\\sqrt{2}", "show_as": "math", "check": "sqrt(given.area)", "given": {"area": 8}})));
    fails(
        json!({"text": {"en": "Which unit is a thousandth of a litre?"}, "answer": "ML", "show_as": "text", "check": "given.unit", "given": {"unit": "mL"}}),
        "differ only in their capitals",
    );
}

#[test]
fn every_language_is_checked_with_its_own_answer_marks_and_unit() {
    let two = json!({"langs": ["en", "es"], "numbers": {"es": {"decimal": ","}}});
    let liters = |answer: Value| {
        json!({
            "text": {"en": "A bottle holds 2.5 litres. How much do 3 bottles hold?", "es": "Una botella tiene 2,5 litros. ¿Cuánto tienen 3 botellas?"},
            "answer": answer,
            "check": "given.liters * given.bottles",
            "given": {"liters": "2.5", "bottles": 3}
        })
    };
    passes(pack_with(two.clone(), liters(json!({"en": "7.5", "es": "7,5"}))));
    fails_in(pack_with(two.clone(), liters(json!({"en": "7.5", "es": "8,5"}))), "The pack states 8,5 (in es)");
    // In English a comma groups thousands: 7,5 is not 7.5.
    fails_in(pack_with(json!({}), liters(json!("7,5"))), "7,5");
    // A given written the language's way is read that way.
    let es = json!({"langs": ["es"], "numbers": {"es": {"decimal": ","}}});
    passes(pack_with(
        es,
        json!({"text": {"es": "Una botella tiene 2,5 litros. ¿Cuánto tienen 3 botellas?"}, "answer": "7,5", "check": "given.litros * 3", "given": {"litros": "2,5"}}),
    ));
    // A unit converts into the answer's: 2 ft is 24 in, not 2.
    fails(
        json!({"text": {"en": "A board is 2 ft long. How long is it in inches?"}, "answer": "2", "unit": {"en": "in"}, "check": "qty(given.ft, \"ft\")", "given": {"ft": 2}}),
        "which is 24 in",
    );
    passes(pack(json!({"text": {"en": "A board is 2 ft long. How long is it in inches?"}, "answer": "24", "unit": {"en": "in"}, "check": "qty(given.ft, \"ft\") * 1", "given": {"ft": 2}})));
}

#[test]
fn what_this_path_does_not_check_yet_is_refused_never_passed() {
    for extra in [
        json!({"open": true}),
        json!({"choices": ["40", "42", "44"]}),
        json!({"varies": true, "wrong": ["41"]}),
        json!({"within": "1"}),
        json!({"proof": [["x = 1", "given"]]}),
        json!({"check": null}),
    ] {
        let r = result(&pack(extra.clone()));
        assert!(!r.ok, "{extra} passed");
    }
}

#[test]
fn a_false_step_is_doubted_in_every_language() {
    let two = json!({"langs": ["en", "es"]});
    let r = result(&pack_with(
        two,
        json!({
            "text": {"en": "A hall has 6 rows of 7 chairs. How many chairs are there?", "es": "Un salón tiene 6 filas de 7 sillas. ¿Cuántas sillas hay?"},
            "solution": {"en": ["\\(6 \\times 7 = {}\\)"], "es": ["\\(6 \\times 7 = 43\\)", "Hay {} sillas."]}
        }),
    ));
    assert!(r.doubts.iter().any(|d| d.starts_with("es step 1")), "{:?}", r.doubts);
    assert!(!r.doubts.iter().any(|d| d.starts_with("en ")), "{:?}", r.doubts);
}

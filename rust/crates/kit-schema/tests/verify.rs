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

/// What this path once refused is worked out now: each passes when it is right, and fails, by the page engine's
/// words, where it is wrong. A problem with no check is still never passed.
#[test]
fn what_this_path_once_refused_is_worked_out() {
    // Choices: the answer is one of them, once.
    passes(pack(json!({"choices": ["40", "42", "44"]})));
    fails(json!({"choices": ["40", "41", "44"]}), "None of the choices is the answer, 42");
    // Answers that vary: the check takes the stated one and refuses each wrong one.
    let varies = json!({"varies": true, "text": {"en": "Name a number of chairs between 40 and 44."}, "given": {"low": 40, "high": 44},
        "check": "answer > given.low && answer < given.high"});
    let mut ok = varies.clone();
    ok["wrong"] = json!(["45"]);
    passes(pack(ok));
    let mut takes = varies;
    takes["wrong"] = json!(["41"]);
    fails(takes, "check takes 41, which the pack lists as wrong");
    // About right: within takes a check's answer as near as it says.
    passes(pack(json!({"answer": "42.5", "within": "1"})));
    fails(json!({"answer": "44", "within": "1"}), "The pack states about 44, and takes 43 to 45, but check gives 42");
    // A proof, read line by line, and an open problem's check, which keeps what its key shows.
    passes(pack(json!({"check": null, "answer": null, "proof": [["m∠1 + m∠2 = 180", "Linear pair"], ["m∠2 + m∠3 = 180", "Linear pair"], ["m∠1 = m∠3", "Substitution"]], "prove": "∠1 ≅ ∠3"})));
    fails(json!({"check": null, "answer": null, "proof": [["m∠1 + m∠2 = 90", "Linear pair"]]}), "does not have the form that reason gives");
    passes(pack(json!({"open": true, "answer": null, "check": "keep(\"chairs\", given.rows * given.per_row)", "look_for": {"en": ["{kept.chairs} chairs."]}})));
    fails(json!({"open": true, "answer": null}), "This one keeps nothing");
    // A problem in parts: each part by its own id, and what they share once.
    let parts = pack(json!({"answer": null, "check": null, "part": [
        {"text": {"en": "How many in one row?"}, "answer": "7", "check": "given.per_row"},
        {"text": {"en": "How many in all?"}, "answer": "43", "check": "given.rows * given.per_row"}
    ]}));
    let report = check_pack(&parts);
    let ids: Vec<&str> = report.results.iter().map(|r| r.id.as_str()).collect();
    assert_eq!(ids[..2], ["p1.a", "p1.b"]);
    assert!(report.results[1].errors.iter().any(|e| e.contains("The pack states 43 but check gives 42")), "{report:?}");
    assert_eq!(report.results[1].of.as_deref(), Some("p1"));

    let r = result(&pack(json!({"check": null})));
    assert!(!r.ok, "a problem with no check passed");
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
    assert_eq!(
        r.doubts,
        vec!["The solution, step 1 (es) writes 6 × 7 = 43, where 6 × 7 is 42. Put the line right; where it shows a \
              mistake on purpose, put the equation in quotation marks, as someone's words."]
    );
}

/// The words, read beside the check: each check of web/core.js the DSL path now makes, from the parity probes.
#[test]
fn the_words_are_read_beside_the_check() {
    // A false equation in any line: plain words, a hint, the text itself.
    doubted(
        json!({"hints": {"en": ["Count: 6 + 6 + 6 + 6 + 6 + 6 = 37, so keep going.", "Rows times seats.", "Multiply."]}}),
        "Hint 1 writes 6 + 6 + 6 + 6 + 6 + 6 = 37",
    );
    doubted(json!({"work": {"en": "Each row: 6 × 7 = 43."}}), "The work line writes 6 × 7 = 43");
    // ... and not one in quotation marks, shown on purpose.
    passes(pack(json!({"hints": {"en": ["A student wrote \"6 × 7 = 43\". What went wrong?", "Rows times seats.", "Multiply."]}})));
    // The words ask for a product, and the check adds.
    doubted(json!({"check": "given.rows + given.per_row", "answer": "13"}), "ask for a product");
    // A number the problem gives that no check reads, and one it leaves out on purpose.
    doubted(json!({"given": {"rows": 6, "per_row": 7, "stand": 3}}), "The problem gives stand, and no check reads it");
    passes(pack(json!({"given": {"rows": 6, "per_row": 7, "stand": 3}, "check": "extra(given.stand)\ngiven.rows * given.per_row"})));
    // A picture with numbers the words do not state, that no check reads.
    doubted(
        json!({"figure": {"shape": [[0, 0], [9, 0], [9, 4]], "sides": ["9 m", "4 m", "?"]}}),
        "The picture shows 9",
    );
    // A picture that prints the answer.
    doubted(json!({"figure": {"tally": 42, "label": "42 chairs"}}), "and that is the answer, so the picture gives it away");
    // Rounding to another place than the words name.
    doubted(
        json!({"text": {"en": "A rope 7.25 m long is cut in 3. How long is each piece, to the nearest tenth?"},
               "given": {"long": 7.25, "parts": 3}, "check": "round(given.long / given.parts, 2)", "answer": "2.42"}),
        "Round to the place the problem names: round(value, 1)",
    );
    // An equation with two solutions, and an answer that gives one.
    doubted(
        json!({"text": {"en": "Solve x^2 = 49."}, "given": {"n": 49}, "check": "root(given.n, 2)", "answer": "7"}),
        "which has 2 solutions, -7 and 7",
    );
    // A verdict a check reaches by trying cases.
    doubted(
        json!({"text": {"en": "Is n^2 + n even always, sometimes or never? Try n = 1 to 5."}, "given": {"top": 6},
               "check": "if sum(range(1, given.top)) > 0 { \"always\" } else { \"never\" }", "answer": "always", "show_as": "text"}),
        "from cases it works through itself",
    );
    // A unit the question asks for, and an area in a unit of length.
    doubted(
        json!({"text": {"en": "A rug is 6 ft by 7 ft. What is the area of the rug?"}, "unit": {"en": "ft"}}),
        "asks for an area, and the unit of the answer is \"ft\"",
    );
    // A unit fact the check gets wrong: 10 inches to a foot.
    doubted(
        json!({"text": {"en": "A board is 3 feet long. How many inches is that?"}, "given": {"feet": 3},
               "check": "given.feet * 10", "answer": "30"}),
        "1 ft is 12 in. check never uses 12: it uses 10",
    );
    // A polynomial the check types with a sign the words do not print.
    doubted(
        json!({"text": {"en": "Find the value of \\(x^2 - 5x + 6\\) when \\(x = {given.x}\\)."}, "given": {"x": 4},
               "check": "poly_eval(P(1, 5, 6), given.x)"}),
        "check builds x^2 + 5x + 6, and the problem prints x^2 - 5x + 6",
    );
    // A given of 0 in front of a letter, and a given the problem does not have.
    fails(
        json!({"text": {"en": "Simplify \\({given.zero}x + 6 \\times 7\\)."}, "given": {"rows": 6, "per_row": 7, "zero": 0}, "check": "extra(given.zero)\ngiven.rows * given.per_row"}),
        "{given.zero} is written in front of a letter",
    );
    fails(json!({"check": "given.rows * given.seats"}), "check reads given.seats, and the problem's given has no seats");
}

#[test]
fn two_languages_state_the_same_numbers() {
    let two = json!({"langs": ["en", "es"]});
    let r = result(&pack_with(
        two,
        json!({"text": {"en": "A hall has 6 rows of 7 chairs. How many chairs are there?",
                        "es": "Un salón tiene 6 filas de 4 sillas. ¿Cuántas sillas hay?"}}),
    ));
    assert!(r.doubts.iter().any(|d| d.starts_with("The text states")), "{:?}", r.doubts);
}

#[test]
fn the_words_outside_the_problems_are_read() {
    let report = check_pack(&pack_with(json!({"title": {"en": "Rows: 6 × 7 = 48"}}), json!({})));
    let words = report.results.iter().find(|r| r.id == "the pack").expect("a result for the pack's own words");
    assert!(words.doubts[0].starts_with("The title writes 6 × 7 = 48, where 6 × 7 is 42"), "{:?}", words.doubts);
    let lines = json!([{ "where": "Warm-up, line 1", "text": {"en": "Start with 5 × 5 = 30."} }]);
    let report = kit_schema::check_pack_with(&pack(json!({})), Some(&lines));
    let planned = report.results.iter().find(|r| r.id == "the lines").expect("a result for the plan's lines");
    assert!(planned.doubts[0].starts_with("Warm-up, line 1 writes 5 × 5 = 30"), "{:?}", planned.doubts);
}

/// A pack with versions is checked in each: a wrong answer in version B fails there, by its own name.
#[test]
fn every_version_of_a_pack_is_checked() {
    let two = pack(json!({"version": [{"given": {"rows": 5, "per_row": 7}, "answer": "35"}]}));
    let report = check_pack(&two);
    assert!(report.ok, "{report:?}");
    assert!(report.results.iter().any(|r| r.id == "p1 (version B)" && r.ok));

    let wrong = pack(json!({"version": [{"given": {"rows": 5, "per_row": 7}, "answer": "36"}]}));
    let report = check_pack(&wrong);
    let b = report.results.iter().find(|r| r.id == "p1 (version B)").expect("version B is checked");
    assert!(!b.ok && b.errors.iter().any(|e| e.contains("The pack states 36 but check gives 35")), "{b:?}");
    assert!(report.results.iter().any(|r| r.id == "p1" && r.ok));
}

/// An example worked more than one way has each method's steps read as its steps.
#[test]
fn an_examples_methods_are_read_as_its_steps() {
    let example = json!({
        "text": {"en": "A hall has 6 rows of 7 chairs. How many chairs are there?"},
        "answer": "42",
        "check": "given.rows * given.per_row",
        "given": {"rows": 6, "per_row": 7},
        "method": [
            {"name": {"en": "Rows"}, "steps": {"en": ["\\(6 \\times 7 = 42\\)"]}},
            {"name": {"en": "Columns"}, "steps": {"en": ["\\(7 \\times 6 = 43\\)"]}}
        ]
    });
    let p = pack_with(json!({"example": example}), json!({}));
    let report = check_pack(&p);
    let ex = report.results.iter().find(|r| r.id == "example").expect("the example is checked");
    assert!(ex.ok, "{ex:?}");
    assert!(ex.doubts.iter().any(|d| d.contains("7 × 6 = 43, where 7 × 6 is 42")), "{:?}", ex.doubts);
}

#[test]
fn the_unit_of_the_answer_is_the_one_asked_for_and_worked_into() {
    // A question that says cubic asks for cubic units.
    doubted(
        json!({"text": {"en": "A box is {given.rows} ft by {given.per_row} ft by 1 ft. How many cubic feet does it hold?"}, "unit": {"en": "sq ft"}}),
        "asks for cubic feet, and the unit of the answer is \"sq ft\"",
    );
    passes(pack(json!({"text": {"en": "A box is {given.rows} ft by {given.per_row} ft by 1 ft. How many cubic feet does it hold?"}, "unit": {"en": "cu ft"}})));
    // Amounts in feet and an answer in inches that the check never works into.
    doubted(
        json!({"text": {"en": "A wall is {given.rows} ft by {given.per_row} ft. How much is that?"}, "unit": {"en": "in"}}),
        "gives its amounts in ft, and the answer is in in. check never turns one into the other: 1 ft is 12 in",
    );
}

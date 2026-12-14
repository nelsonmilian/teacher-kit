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

fn board_problem(extra: Value) -> Value {
    let mut p = json!({
        "text": {"en": "A board is 3 ft long. How long is it in inches?"},
        "answer": "36",
        "unit": {"en": "in"},
        "check": "qty(given.ft, \"ft\")",
        "given": {"ft": 3}
    });
    for (k, v) in extra.as_object().unwrap() {
        if v.is_null() {
            p.as_object_mut().unwrap().remove(k);
        } else {
            p[k] = v.clone();
        }
    }
    p
}

fn box_volume_problem(extra: Value) -> Value {
    let mut p = json!({
        "text": {"en": "A box is 4 ft by 3 ft by 2 ft. What is its volume in cubic feet?"},
        "answer": "24",
        "unit": {"en": "cu ft"},
        "within": "1",
        "check": "qty(given.l, \"ft\") * qty(given.w, \"ft\") * qty(given.h, \"ft\")",
        "given": {"l": 4, "w": 3, "h": 2}
    });
    for (k, v) in extra.as_object().unwrap() {
        if v.is_null() {
            p.as_object_mut().unwrap().remove(k);
        } else {
            p[k] = v.clone();
        }
    }
    p
}

fn boards_list_problem(extra: Value) -> Value {
    let mut p = json!({
        "text": {"en": "Two boards are 2 ft and 3 ft long. How long is each board in inches?"},
        "answer": "24, 36",
        "unit": {"en": "in"},
        "check": "[qty(given.a, \"ft\"), qty(given.b, \"ft\")]",
        "given": {"a": 2, "b": 3}
    });
    for (k, v) in extra.as_object().unwrap() {
        if v.is_null() {
            p.as_object_mut().unwrap().remove(k);
        } else {
            p[k] = v.clone();
        }
    }
    p
}

#[test]
fn within_honors_target_unit_for_check_and_cross_check() {
    // Exact 3 ft in inches = 36 stays valid.
    passes(pack(board_problem(json!({}))));

    // With tolerance, 3 ft confirms 36 in (and a cross_check in yd confirms 36 in).
    passes(pack(board_problem(json!({
        "within": "1",
        "cross_check": "unit(qty(given.ft, \"ft\"), \"yd\")"
    }))));
    passes(pack(board_problem(json!({"answer": "36.5", "within": "1"}))));

    // With tolerance, 3 ft must NOT confirm 3 in.
    fails(board_problem(json!({"answer": "3", "within": "1"})), "36");

    // With tolerance, a cross_check in the wrong unit (36 ft = 432 in) must NOT confirm 36 in.
    fails(
        board_problem(json!({
            "within": "1",
            "cross_check": "qty(given.ft * known(12), \"ft\")"
        })),
        "432",
    );

    // Area vs volume is incompatible even with tolerance (for both check and cross_check).
    passes(pack(box_volume_problem(json!({}))));
    fails(
        box_volume_problem(json!({"check": "qty(given.l, \"ft\") * qty(given.w * given.h, \"ft\")"})),
        "measure different things",
    );
    fails(
        box_volume_problem(json!({"cross_check": "qty(given.l, \"ft\") * qty(given.w * given.h, \"ft\")"})),
        "measure different things",
    );
}

#[test]
fn choices_honor_target_unit_exact_and_within() {
    // Exact: allow valid 36, 3, 42; reject duplicate 36 and 36.0.
    passes(pack(board_problem(json!({"choices": ["36", "3", "42"]}))));
    fails(
        board_problem(json!({"choices": ["36", "36.0", "42"]})),
        "Choice B (36.0) is the answer too",
    );

    // With within: allow valid 36, 3, 42; reject duplicate 36 and 36.0.
    passes(pack(board_problem(json!({"within": "1", "choices": ["36", "3", "42"]}))));
    fails(
        board_problem(json!({"within": "1", "choices": ["36", "36.0", "42"]})),
        "Choice B (36.0) is the answer too",
    );

    // With within and a rounded stated answer: allow unconverted distractor 3, reject duplicate 36 or 36.50.
    passes(pack(board_problem(json!({"answer": "36.5", "within": "1", "choices": ["36.5", "3", "42"]}))));
    fails(
        board_problem(json!({"answer": "36.5", "within": "1", "choices": ["36.5", "36", "42"]})),
        "Choice B (36) is the answer too",
    );
    fails(
        board_problem(json!({"answer": "36.5", "within": "1", "choices": ["36.5", "36.50", "42"]})),
        "Choice B (36.50) is the answer too",
    );
}

#[test]
fn traps_honor_target_unit_and_reject_correct_answer_in_other_units() {
    // Exact: a trap giving the right answer in different units (1 yd = 36 in) is rejected.
    fails(
        board_problem(json!({"trap": "unit(qty(given.ft, \"ft\"), \"yd\")"})),
        "gives the right answer",
    );
    // Exact without explicit answer unit: check gives 3 ft, trap gives 36 in (same quantity) -> rejected.
    fails(
        json!({
            "text": {"en": "A board is 3 ft long. How long is it?"},
            "answer": "3",
            "check": "qty(given.ft, \"ft\")",
            "trap": "unit(qty(given.ft, \"ft\"), \"in\")",
            "given": {"ft": 3}
        }),
        "gives the right answer",
    );

    // With within: traps giving 3 ft or 1 yd match 36 in and must be rejected (whether check is qty or scalar).
    fails(
        board_problem(json!({"within": "1", "trap": "qty(given.ft, \"ft\")"})),
        "within allows",
    );
    fails(
        board_problem(json!({"within": "1", "trap": "unit(qty(given.ft, \"ft\"), \"yd\")"})),
        "within allows",
    );
    fails(
        board_problem(json!({
            "within": "1",
            "check": "given.ft * known(12)",
            "trap": "qty(given.ft, \"ft\")"
        })),
        "within allows",
    );

    // With within: genuinely wrong traps (3 in, 36 ft = 432 in, or area 24 sq ft vs volume 24 cu ft) are allowed.
    passes(pack(board_problem(json!({"within": "1", "trap": "qty(given.ft, \"in\")"}))));
    passes(pack(board_problem(json!({"within": "1", "trap": "qty(given.ft * known(12), \"ft\")"}))));
    passes(pack(box_volume_problem(json!({"trap": "qty(given.l, \"ft\") * qty(given.w * given.h, \"ft\")"}))));
}

#[test]
fn converted_lists_honor_target_unit_exact_within_traps_and_choices() {
    // Exact converted lists: [2 ft, 3 ft] confirms "24, 36" in inches, not "2, 3".
    passes(pack(boards_list_problem(json!({}))));
    fails(boards_list_problem(json!({"answer": "2, 3"})), "24");

    // Exact area-vs-volume list mismatch is rejected.
    let area_as_vol = json!({
        "text": {"en": "Two boxes have volumes 2 cu ft and 3 cu ft. What are their volumes in cubic feet?"},
        "answer": "2, 3",
        "unit": {"en": "cu ft"},
        "check": "[qty(given.a, \"sq ft\"), qty(given.b, \"sq ft\")]",
        "given": {"a": 2, "b": 3}
    });
    fails(area_as_vol.clone(), "measure different things");

    // With within: converted list check and cross_check pass; unconverted and incompatible fail.
    passes(pack(boards_list_problem(json!({
        "within": "1",
        "cross_check": "[unit(qty(given.a, \"ft\"), \"yd\"), unit(qty(given.b, \"ft\"), \"yd\")]"
    }))));
    passes(pack(boards_list_problem(json!({"within": ["1", "2"]}))));
    fails(boards_list_problem(json!({"answer": "2, 3", "within": "1"})), "24");
    let mut area_as_vol_within = area_as_vol;
    area_as_vol_within["within"] = json!("1");
    fails(area_as_vol_within, "measure different things");

    // Converted list traps in different units are rejected (exact and within); unconverted trap is allowed.
    fails(
        boards_list_problem(json!({
            "trap": "[unit(qty(given.a, \"ft\"), \"yd\"), unit(qty(given.b, \"ft\"), \"yd\")]"
        })),
        "gives the right answer",
    );
    fails(
        boards_list_problem(json!({
            "within": "1",
            "trap": "[unit(qty(given.a, \"ft\"), \"yd\"), unit(qty(given.b, \"ft\"), \"yd\")]"
        })),
        "within allows",
    );
    passes(pack(boards_list_problem(json!({
        "within": "1",
        "trap": "[qty(given.a, \"in\"), qty(given.b, \"in\")]"
    }))));

    // Converted list choices honor target unit (exact and within).
    passes(pack(boards_list_problem(json!({"choices": ["24", "36", "2", "3"]}))));
    fails(
        boards_list_problem(json!({"choices": ["24", "36", "36.0", "2"]})),
        "Choice C (36.0) is the answer too",
    );
    passes(pack(boards_list_problem(json!({"within": "1", "choices": ["24", "36", "2", "3"]}))));
    fails(
        boards_list_problem(json!({"within": "1", "choices": ["24", "36", "36.0", "2"]})),
        "Choice C (36.0) is the answer too",
    );
}

#[test]
fn dimensionless_ratios_and_mixed_compound_units_verify_in_packs() {
    passes(pack(json!({
        "text": {"en": "A tank holds 2 cubic meters of water. How many 1 liter bottles does it fill?"},
        "answer": "2000",
        "check": "qty(given.m3, \"cu m\") / qty(given.l, \"L\")",
        "given": {"m3": 2, "l": 1}
    })));
    passes(pack(json!({
        "text": {"en": "A field has area 1 acre. How many 1 sq ft plots fit in it?"},
        "answer": "43560",
        "check": "qty(given.a, \"acre\") / qty(given.s, \"sq ft\")",
        "given": {"a": 1, "s": 1}
    })));
    passes(pack(json!({
        "text": {"en": "A strip measures 6 ft*in. What is its area in square feet?"},
        "answer": "1/2",
        "unit": {"en": "sq ft"},
        "check": "qty(given.area, \"ft*in\")",
        "given": {"area": 6}
    })));
    passes(pack(json!({
        "text": {"en": "A strip measures 6 ft*in. What is its area in square inches?"},
        "answer": "72",
        "unit": {"en": "sq in"},
        "check": "qty(given.area, \"ft*in\")",
        "given": {"area": 6}
    })));
    passes(pack(json!({
        "text": {"en": "How many inches are in 1 foot?"},
        "answer": "12",
        "check": "qty(given.n, \"ft/in\")",
        "given": {"n": 1}
    })));
    passes(pack(json!({
        "text": {"en": "A pipe flows at 2 cubic meters per minute. What is the flow rate in L/s?"},
        "answer": "100/3",
        "unit": {"en": "L/s"},
        "check": "qty(given.flow, \"cu m/min\")",
        "given": {"flow": 2}
    })));
}

/// A problem in letters with no numbers to state: its answer is worked out from the letters alone.
fn lettered(check: &str, answer: &str, letters: Value) -> Value {
    json!({
        "text": {"en": format!("Simplify {}.", check.replace("P(\"", "").replace("\")", ""))},
        "answer": answer,
        "show_as": "math",
        "check": check,
        "given": null,
        "letters": letters,
    })
}

#[test]
fn letters_said_to_be_above_zero_take_the_forms_a_book_gives_them() {
    let both = json!({"x": "positive", "y": "positive"});
    for (check, answer) in [
        (r#"root(P("x").pow(2))"#, "x"),
        (r#"root(P("x").pow(5).mul(P("y").pow(2)).mul(18))"#, r"3x^2y\sqrt{2x}"),
        (r#"ln(P("x").pow(2).mul(P("y")))"#, r"2\ln x + \ln y"),
    ] {
        passes(pack(lettered(check, answer, both.clone())));
        // Said once for the whole pack, it holds in each problem.
        passes(pack_with(json!({"letters": both}), lettered(check, answer, Value::Null)));
        // Not said, a letter may be below zero, and these are not the same.
        let r = result(&pack(lettered(check, answer, Value::Null)));
        assert!(!r.ok, "{check} gave {answer} with no letters said: {r:?}");
    }
    // A key that only leaves out a point where the check has no value is a key either way.
    passes(pack(lettered(r#"P("x").pow(2).div(P("x"))"#, "x", both)));
    passes(pack(lettered(r#"P("x").pow(2).div(P("x"))"#, "x", Value::Null)));
    // Only the letters said: y may still be below zero.
    let r = result(&pack(lettered(r#"root(P("x").pow(2).mul(P("y").pow(2)))"#, "xy", json!({"x": "positive"}))));
    assert!(!r.ok, "{r:?}");
}

#[test]
fn a_part_says_its_letters_beside_the_problems() {
    let mut whole: Value = serde_json::to_value(pack(json!({
        "text": {"en": "Simplify each expression in x and y."},
        "answer": null, "check": null, "given": null,
        "letters": {"x": "positive"},
        "part": [
            {"text": {"en": "(a)"}, "answer": "x", "show_as": "math", "check": r#"root(P("x").pow(2))"#},
            {"text": {"en": "(b)"}, "answer": "xy", "show_as": "math", "check": r#"root(P("x").pow(2).mul(P("y").pow(2)))"#,
             "letters": {"y": "positive"}},
        ],
    })))
    .unwrap();
    whole["checker"] = json!("dsl");
    let report = check_pack(&serde_json::from_value(whole).unwrap());
    assert!(report.schema_errors.is_empty(), "{:?}", report.schema_errors);
    for r in &report.results {
        assert!(r.ok, "{r:?}");
    }
}

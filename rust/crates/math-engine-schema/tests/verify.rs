//! A pack passes only when every answer was worked out: the cases the parity and language sweeps of 2026-12-11
//! found the DSL path passing where the page engine refuses or doubts, each as a small pack.

use math_engine_schema::{check_pack, ItemCheckResult, Pack};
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
    Pack::from_loaded_json(whole).expect("a pack")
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
    fails_in(pack_with(two.clone(), liters(json!({"en": "7.5", "es": "8,5"}))), "In es: The pack states 8,5 but check gives 7.5.");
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
    let lp_proof = json!({"check": null, "answer": null, "proof": [["m∠1 + m∠2 = 180", "Linear pair"], ["m∠2 + m∠3 = 180", "Linear pair"], ["m∠1 = m∠3", "Substitution"]], "prove": "∠1 ≅ ∠3"});
    let lp_unverified = result(&pack(lp_proof.clone()));
    assert!(lp_unverified.ok && lp_unverified.errors.is_empty() && !lp_unverified.doubts.is_empty(), "{lp_unverified:?}");
    let mut lp_with_fig = lp_proof;
    lp_with_fig["figure"] = json!({"geometry": [
        {"point": "A", "at": [0, 0]}, {"point": "B", "at": [6, 4]},
        {"point": "C", "at": [0, 4]}, {"point": "D", "at": [6, 0]},
        {"point": "O", "at": [3, 2]},
        {"line": "AB"}, {"line": "CD"},
        {"angle": "AOC", "name": "1"}, {"angle": "COB", "name": "2"}, {"angle": "BOD", "name": "3"}
    ]});
    passes(pack(lp_with_fig));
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
    // A number the picture holds but does not print: one it leaves blank, where it lands, how tall a bar stands.
    let quiet = |figure: Value, text: &str, check: &str, answer: &str| {
        let report = result(&pack(json!({"text": {"en": text}, "answer": answer, "check": check, "figure": figure})));
        assert!(report.ok, "{:?}", report.errors);
        assert!(!report.doubts.iter().any(|d| d.contains("gives it away")), "{:?}", report.doubts);
    };
    quiet(json!({"line": [0, 10], "labels": "all", "hops": [[4, 7, "+3"]], "blank": [7]}), "Pip is at 4 and hops 3. Where does Pip land?", "figure.hops[0][0] + 3", "7");
    quiet(json!({"bar_graph": [["tomato", 12], ["bean", 6]], "step": 2}), "How many more tomato plants are there than bean plants?", "figure.bar_graph[0][1] - figure.bar_graph[1][1]", "6");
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
    // A Greek letter is a letter too, written \\theta or θ.
    for angle in ["\\theta", "θ"] {
        fails(
            json!({"text": {"en": format!("Simplify \\({{given.zero}}{angle} + 6 \\times 7\\).")}, "given": {"rows": 6, "per_row": 7, "zero": 0}, "check": "extra(given.zero)\ngiven.rows * given.per_row"}),
            "{given.zero} is written in front of a letter",
        );
    }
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
    let report = math_engine_schema::check_pack_with(&pack(json!({})), Some(&lines));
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

#[test]
fn a_key_signed_in_another_unit_than_the_question_asks_for_is_doubted() {
    let sum = |text: &str, answer: &str| json!({"text": {"en": text}, "answer": answer, "check": "given.a + given.b", "given": {"a": 25, "b": 22}});
    for (text, good, bad, doubt) in [
        ("How many cents are {given.a} cents and {given.b} cents?", "47¢", "$47", "asks for ¢ and the answer uses $"),
        ("How many dollars are {given.a} dollars and {given.b} dollars?", "$47", "47¢", "asks for $ and the answer uses ¢"),
        ("An angle measures {given.a} degrees plus {given.b} degrees. What is its measure?", "47°", "$47", "asks for ° and the answer uses $"),
    ] {
        passes(pack(sum(text, good)));
        doubted(sum(text, bad), &format!("The en question {doubt}. Check the unit."));
    }
    // Each language is read in its own words, with its own key.
    doubted(
        json!({"text": {"en": "How many cents in all?", "es": "¿Cuántos centavos hay en total?"}, "answer": {"en": "47¢", "es": "47 $"},
               "check": "given.a + given.b", "given": {"a": 25, "b": 22}}),
        "The es question asks for ¢ and the answer uses $. Check the unit.",
    );
    // An angle with a price is about money, and a unit the pack declares is checked where the check is compared.
    passes(pack(sum("A protractor that measures an angle in degrees costs {given.a} dollars and {given.b} dollars of tax. What is the price?", "$47")));
    fails(json!({"text": {"en": "How many cents in all?"}, "answer": "$47", "unit": {"en": "cents"}, "check": "given.a + given.b", "given": {"a": 25, "b": 22}}), "Check the unit");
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

/// One problem whose check gives 3/4, stated one way and printed in one form.
fn three_fourths(answer: &str, show_as: Value) -> Pack {
    pack(json!({"text": {"en": "6 of 8 seats are full. What part is full?"}, "answer": answer, "show_as": show_as,
        "check": "given.full / given.seats", "given": {"full": 6, "seats": 8}}))
}

#[test]
fn a_number_written_in_latex_is_read_as_the_number_in_every_form() {
    for show_as in [Value::Null, json!("math"), json!("fraction"), json!("decimal")] {
        for answer in ["\\frac{3}{4}", "\\dfrac{3}{4}", "\\tfrac{3}{4}", "\\left(\\frac{3}{4}\\right)", "$\\frac{3}{4}$"] {
            let r = result(&three_fourths(answer, show_as.clone()));
            assert!(r.ok, "{answer} as {show_as}: {:?}", r.errors);
        }
    }
    // A mixed number, and a sign in front of a fraction or inside it.
    let rope = |answer: &str, show_as: Value| pack(json!({"text": {"en": "A rope of 26 feet is cut into 3 equal pieces. How many feet is each?"},
        "answer": answer, "show_as": show_as, "check": "given.feet / given.pieces", "given": {"feet": 26, "pieces": 3}}));
    for show_as in [Value::Null, json!("math"), json!("mixed"), json!("fraction")] {
        for answer in ["8\\frac{2}{3}", "8 \\frac{2}{3}", "8\\tfrac{2}{3}", "\\frac{26}{3}"] {
            let r = result(&rope(answer, show_as.clone()));
            assert!(r.ok, "{answer} as {show_as}: {:?}", r.errors);
        }
    }
    let below = |answer: &str| pack(json!({"text": {"en": "It was 3 degrees and fell 4 degrees an hour for 2 hours. How many degrees fell, as a part of 16 below?"},
        "answer": answer, "show_as": "math", "check": "0 - given.fell * given.hours / given.below", "given": {"fell": 4, "hours": 2, "below": 16}}));
    for answer in ["-\\frac{1}{2}", "\\frac{-1}{2}", "\\frac{1}{-2}", "−\\frac{1}{2}", "-\\left(\\frac{1}{2}\\right)"] {
        let r = result(&below(answer));
        assert!(r.ok, "{answer}: {:?}", r.errors);
    }
    // What only comes to the number is not the number written down, and another number is another number.
    for answer in ["\\frac12", "\\frac{1.5}{2}", "\\frac{1}{2} + \\frac{1}{4}", "3 \\times \\frac{1}{4}", "\\frac{3}{5}", "1\\frac{3}{4}", "\\frac{3}{4}."] {
        let r = result(&three_fourths(answer, json!("math")));
        assert!(!r.ok, "{answer} was taken");
    }
}

#[test]
fn a_fraction_in_latex_is_held_to_lowest_terms_as_a_plain_one_is() {
    // Where the key prints the fraction as the pack writes it, the writing has to be the check's own.
    for show_as in [Value::Null, json!("math"), json!("fraction")] {
        for answer in ["6/8", "\\frac{6}{8}", "\\dfrac{6}{8}", "\\left(\\frac{6}{8}\\right)", "(6/8)"] {
            let r = result(&three_fourths(answer, show_as.clone()));
            assert!(!r.ok && r.errors.iter().any(|e| e.contains("not in lowest terms") && e.contains("Fraction(3, 4).over(12)") && e.contains("state 3/4.")), "{answer} as {show_as}: {r:?}");
        }
    }
    // Asked for as a decimal, the key prints the number, 0.75, and the writing says nothing.
    for answer in ["6/8", "\\frac{6}{8}"] {
        let r = result(&three_fourths(answer, json!("decimal")));
        assert!(r.ok, "{answer}: {:?}", r.errors);
    }
    // A percent is stated with its sign, however the number is written.
    for answer in ["3/4", "0.75", "\\frac{3}{4}", "\\frac{6}{8}"] {
        fails_in(three_fourths(answer, json!("percent")), "prints as 75%");
    }
    let r = result(&three_fourths("75\\%", json!("percent")));
    assert!(r.ok, "{:?}", r.errors);
    let rope = |answer: &str, show_as: Value| pack(json!({"text": {"en": "A rope of 26 feet is cut into 3 equal pieces. How many feet is each?"},
        "answer": answer, "show_as": show_as, "check": "given.feet / given.pieces", "given": {"feet": 26, "pieces": 3}}));
    for (answer, show_as, lowest) in [
        ("8\\frac{4}{6}", Value::Null, Some("8 2/3")), ("8\\frac{4}{6}", json!("math"), Some("8 2/3")), ("8\\frac{4}{6}", json!("mixed"), Some("8 2/3")),
        ("8 4/6", json!("mixed"), Some("8 2/3")), ("\\frac{52}{6}", json!("fraction"), Some("26/3")), ("\\frac{52}{6}", json!("math"), Some("26/3")),
        ("8\\frac{4}{6}", json!("fraction"), None), ("\\frac{52}{6}", json!("mixed"), None), ("52/6", json!("mixed"), None),
    ] {
        let r = result(&rope(answer, show_as.clone()));
        match lowest {
            Some(lowest) => assert!(!r.ok && r.errors.iter().any(|e| e.contains(&format!("state {lowest}."))), "{answer} as {show_as}: {r:?}"),
            None => assert!(r.ok, "{answer} as {show_as}: {:?}", r.errors),
        }
    }
    // A whole number over 1, or over what divides it, is a way of writing it too.
    for answer in ["\\frac{42}{1}", "\\frac{84}{2}", "84/2"] {
        fails(json!({"answer": answer}), "state 42.");
    }
    for answer in ["{42}", "(42)", "\\text{42}"] {
        let r = result(&pack(json!({"answer": answer, "show_as": "math"})));
        assert!(r.ok, "{answer}: {:?}", r.errors);
    }
}

/// One problem whose check gives the list 1/2, 3/4.
fn halves_and_fourths(answer: &str, show_as: Value) -> Pack {
    pack(json!({"text": {"en": "A pie is cut in 4. Jo eats 2 pieces and Sam eats 3. What part does each eat?"}, "answer": answer, "show_as": show_as,
        "check": "[given.jo / given.cut, given.sam / given.cut]", "given": {"cut": 4, "jo": 2, "sam": 3}}))
}

#[test]
fn a_list_reads_the_numbers_written_in_latex_in_it() {
    for show_as in [Value::Null, json!("math"), json!("fraction"), json!("decimal")] {
        for answer in ["\\frac{1}{2}, \\frac{3}{4}", "\\frac{1}{2},\\frac{3}{4}", "\\dfrac{1}{2}, 0.75", "0.5, \\frac{3}{4}", "1/2,3/4", "0.5,0.75"] {
            let r = result(&halves_and_fourths(answer, show_as.clone()));
            assert!(r.ok, "{answer} as {show_as}: {:?}", r.errors);
        }
    }
    for answer in ["\\frac{3}{4}, \\frac{1}{2}", "\\frac{1}{2}, \\frac{3}{4}, 1", "\\frac{1}{2} \\frac{3}{4}", "\\frac{1}{2}"] {
        let r = result(&halves_and_fourths(answer, json!("math")));
        assert!(!r.ok, "{answer} was taken");
    }
    // A fraction of the list that is not in lowest terms, in LaTeX or plain.
    for show_as in [Value::Null, json!("math"), json!("fraction")] {
        for answer in ["\\frac{2}{4}, \\frac{3}{4}", "2/4, 3/4", "1/2, \\frac{6}{8}", "\\frac{1}{2}, 6/8"] {
            let r = result(&halves_and_fourths(answer, show_as.clone()));
            assert!(!r.ok && r.errors.iter().any(|e| e.contains("with a fraction that is not in lowest terms")), "{answer} as {show_as}: {r:?}");
        }
    }
    let r = result(&halves_and_fourths("2/4, \\frac{6}{8}", json!("decimal")));
    assert!(r.ok, "{:?}", r.errors);
    // Roots stated as one with ±, and in either order.
    let roots = |answer: &str, show_as: Value| pack(json!({"text": {"en": "Solve 4x^2 - 1 = 0."}, "answer": answer, "show_as": show_as,
        "check": "solve(P(given.e))", "given": {"e": "4x^2 - 1"}}));
    for answer in ["-\\frac{1}{2}, \\frac{1}{2}", "\\frac{1}{2}, -\\frac{1}{2}", "\\pm\\frac{1}{2}", "\\pm \\frac{1}{2}", "±\\frac{1}{2}", "-0.5, \\frac{1}{2}"] {
        let r = result(&roots(answer, json!("math")));
        assert!(r.ok, "{answer}: {:?}", r.errors);
    }
    let r = result(&roots("-\\frac{2}{4}, \\frac{1}{2}", json!("math")));
    assert!(!r.ok && r.errors.iter().any(|e| e.contains("with a fraction that is not in lowest terms")), "{r:?}");
    let r = result(&roots("-\\frac{1}{2}, \\frac{1}{2}", Value::Null));
    assert!(r.ok, "{:?}", r.errors);
}

#[test]
fn an_answer_in_latex_that_is_no_number_has_to_be_typeset() {
    let typeset = "is written in LaTeX. Add show_as = \"math\", so the key typesets it.";
    // Roots as one with \pm: the key would print the code.
    let roots = |answer: &str, show_as: Value| pack(json!({"text": {"en": "Solve 4x^2 - 1 = 0."}, "answer": answer, "show_as": show_as,
        "check": "solve(P(given.e))", "given": {"e": "4x^2 - 1"}}));
    fails_in(roots("\\pm\\frac{1}{2}", Value::Null), typeset);
    fails_in(roots("\\pm 1/2", Value::Null), typeset);
    let r = result(&roots("±1/2", Value::Null));
    assert!(r.ok, "{:?}", r.errors);
    // A point.
    let point = |answer: &str, show_as: Value| pack(json!({"text": {"en": "A line joins (0, 2) and (3, 4). What is its midpoint?"}, "answer": answer, "show_as": show_as,
        "check": "midpoint(Point(given.a, given.b), Point(given.c, given.d))", "given": {"a": 0, "b": 2, "c": 3, "d": 4}}));
    fails_in(point("(\\frac{3}{2}, 3)", Value::Null), typeset);
    fails_in(point("(1\\frac{1}{2}, 3)", Value::Null), typeset);
    for answer in ["(\\frac{3}{2}, 3)", "(1\\frac{1}{2}, 3)", "(\\dfrac{3}{2}, 3)", "\\left(\\frac{3}{2}, 3\\right)", "(3/2, 3)", "(1.5, 3)"] {
        let r = result(&point(answer, json!("math")));
        assert!(r.ok, "{answer}: {:?}", r.errors);
    }
    let r = result(&point("(3/2, 3)", Value::Null));
    assert!(r.ok, "{:?}", r.errors);
    // A limit that is no number, in words and wrapped as words.
    let limit = |check: &str, answer: &str, show_as: Value| pack(json!({"text": {"en": "What does 1 over x, or 1 over x squared, come near as x comes near 0?"},
        "answer": answer, "show_as": show_as, "check": check, "given": Value::Null}));
    let (none, grows) = (r#"limit(P("x").pow(-1), 0)"#, r#"limit(P("x").pow(-2), 0)"#);
    for answer in ["\\text{does not exist}", "\\text{Does not exist.}", "\\text{ does not exist }", "\\text{DNE}", "does not exist", "DNE"] {
        let r = result(&limit(none, answer, json!("math")));
        assert!(r.ok, "{answer}: {:?}", r.errors);
    }
    for answer in ["\\textbf{does not exist}", "\\mathrm{does not exist}", "\\text{undefined}", "does not exist.."] {
        let r = result(&limit(none, answer, json!("math")));
        assert!(!r.ok, "{answer} was taken");
    }
    for answer in ["\\infty", "+\\infty", "\\text{infinity}", "\\mathrm{inf}", "$\\infty$", "∞", "infinity"] {
        let r = result(&limit(grows, answer, json!("math")));
        assert!(r.ok, "{answer}: {:?}", r.errors);
    }
    for answer in ["-\\infty", "\\textbf{infinity}", "\\infty."] {
        let r = result(&limit(grows, answer, json!("math")));
        assert!(!r.ok, "{answer} was taken");
    }
    fails_in(limit(none, "\\text{does not exist}", Value::Null), typeset);
    fails_in(limit(grows, "\\infty", Value::Null), typeset);
    for (check, answer) in [(none, "does not exist"), (grows, "∞"), (grows, "infinity")] {
        let r = result(&limit(check, answer, Value::Null));
        assert!(r.ok, "{answer}: {:?}", r.errors);
    }
}

/// An answer given in each language is worked out in each where one run cannot stand for both: a given that is a
/// different word in each, or a check that says a word each language's way. A note that holds in one says where.
#[test]
fn an_answer_in_words_is_worked_out_in_each_language() {
    let two = json!({"langs": ["en", "es"]});
    let day = |answer: Value| {
        json!({
            "text": {"en": "Today is Monday. What day is it in 3 days?", "es": "Hoy es lunes. ¿Qué día es en 3 días?"},
            "answer": answer,
            "show_as": "text",
            "check": "given.days[given.today + given.later]",
            "given": {
                "days": {"en": ["Monday", "Tuesday", "Wednesday", "Thursday"], "es": ["lunes", "martes", "miércoles", "jueves"]},
                "today": 0,
                "later": 3
            }
        })
    };
    passes(pack_with(two.clone(), day(json!({"en": "Thursday", "es": "jueves"}))));
    fails_in(pack_with(two.clone(), day(json!({"en": "Thursday", "es": "martes"}))), "In es: The pack states martes but check gives jueves.");
    let more = |answer: Value| {
        json!({
            "text": {"en": "Is 7 more than 5?", "es": "¿Es 7 más que 5?"},
            "answer": answer,
            "show_as": "text",
            "check": "if given.a > given.b { record(\"en\", \"yes\", \"es\", \"sí\")[language] } else { \"no\" }",
            "given": {"a": 7, "b": 5}
        })
    };
    passes(pack_with(two.clone(), more(json!({"en": "yes", "es": "sí"}))));
    fails_in(pack_with(two, more(json!({"en": "no", "es": "sí"}))), "In en: The pack states no but check gives yes.");
    // One language, or one answer for both: the check has no language to name, and says where it comes from.
    fails(more(json!("yes")), "in each language");
}

/// A decimal the pack states that is a check's exact number rounded is told to round it, and the place to round to.
#[test]
fn a_decimal_left_unrounded_is_told_how_to_round_it() {
    let loud = |answer: &str, check: &str| json!({"text": {"en": "How loud is a sound 350 times as strong, in decibels?"},
        "answer": answer, "check": check, "given": {"times": 350}});
    fails(loud("25.4", "10 * log(given.times, 10)"), "round it: rounded(value, 0.1).");
    fails(loud("25.44", "10 * log(given.times, 10)"), "round it: rounded(value, 0.01).");
    // Far from the number, or a fraction, it is only a different answer.
    let r = result(&pack(loud("26.4", "10 * log(given.times, 10)")));
    assert!(!r.ok && !r.errors.iter().any(|e| e.contains("rounded(value")), "{:?}", r.errors);
    let r = result(&pack(json!({"answer": "42.5"})));
    assert!(!r.ok && !r.errors.iter().any(|e| e.contains("rounded(value")), "{:?}", r.errors);
}

/// A pack that writes its numbers with a comma for the decimal, and has not said so, is told how to say so: on an
/// answer that matches read that way, and on a given the check cannot read.
#[test]
fn a_pack_that_writes_numbers_another_way_is_told_to_say_so() {
    let how = "[numbers.es] with decimal = \",\".";
    let liters = |answer: &str, given: Value| json!({"text": {"es": "Una jarra tiene 2,5 litros. ¿Cuántos litros hay en 3 jarras?"},
        "answer": answer, "check": "given.litros * 3", "given": {"litros": given}});
    let spanish = |problem: Value| pack_with(json!({"langs": ["es"]}), problem);
    fails_in(spanish(liters("7,5", json!(2.5))), how);
    fails_in(spanish(liters("7,5", json!("2,5"))), "given.litros is 2,5, which check cannot read as a number.");
    fails_in(spanish(liters("7,5", json!("2,5"))), how);
    let r = result(&spanish(liters("8,5", json!(2.5))));
    assert!(!r.ok && !r.errors.iter().any(|e| e.contains(how)), "{:?}", r.errors);
    // Said, it is read that way and confirmed.
    let said = pack_with(json!({"langs": ["es"], "numbers": {"es": {"decimal": ","}}}), liters("7,5", json!("2,5")));
    assert!(result(&said).ok, "{:?}", result(&said).errors);
}

/// What a trap gives is written as the pack writes its answer: a set in braces where the answer is in braces.
#[test]
fn a_set_a_trap_gives_is_written_in_braces_as_the_answer_is() {
    let sets = |answer: &str| pack(json!({"text": {"en": "Red holds 1, 2 and 4, and blue holds 2, 3, 5 and 8. What is the union?"},
        "answer": answer, "show_as": "math", "check": "SetOf(given.red).union(SetOf(given.blue))",
        "trap": "SetOf(given.red).intersect(SetOf(given.blue))", "given": {"red": [1, 2, 4], "blue": [2, 3, 5, 8]}}));
    let r = result(&sets(r"\{1, 2, 3, 4, 5, 8\}"));
    assert!(r.ok, "{:?}", r.errors);
    assert_eq!(r.traps, vec![json!(r"\{2\}")]);
    let r = result(&sets("1, 2, 3, 4, 5, 8"));
    assert_eq!(r.traps, vec![json!("2")]);
}

#[test]
fn a_picture_with_the_given_numbers_in_its_labels_is_read_as_the_sheet_prints_it() {
    passes(pack(json!({
        "text": {"en": "Find the area."},
        "answer": "56",
        "given": {"long": 8, "wide": 7},
        "figure": {"shape": [[0, 0], [8, 0], [8, 7], [0, 7]], "sides": ["{given.long} cm", "{given.wide} cm", "", ""]},
        "check": "F(split(figure.sides[0], \" \")[0]) * F(split(figure.sides[1], \" \")[0])"
    })));
}

#[test]
fn picture_reads_follow_the_selected_labels_and_not_every_given_in_the_picture() {
    let mut problem = json!({
        "text": {"en": "Double the first length."}, "answer": "16",
        "given": {"left": 8, "spare": 8},
        "figure": {"sides": ["{given.left} cm", "{given.spare} cm"]},
        "check": "let labels = figure.sides\n2 * F(split(labels[0], \" \")[0])"
    });
    doubted(problem.clone(), "gives spare, and no check reads it");
    problem["_figure_template"] = problem["figure"].clone();
    problem["figure"] = json!({"sides": ["8 cm", "8 cm"]});
    doubted(problem.clone(), "gives spare, and no check reads it");
    problem["cross_check"] = json!("F(split(figure.sides[1], \" \")[0]) * 2");
    passes(pack(problem));
}

#[test]
fn picture_sources_must_agree_with_the_rendered_values() {
    doubted(json!({
        "text": {"en": "Find the sum."}, "answer": "9", "given": {"first": 4, "other": 6},
        "figure": {"dice": [4, 5]}, "_figure_template": {"dice": ["{given.first}", "{given.other}"]},
        "check": "sum(figure.dice)"
    }), "gives other, and no check reads it");
}

/// Counting a picture's things reads how many there are: the given that filled the whole list, and none of the labels
/// that fill it one by one.
#[test]
fn a_count_of_a_picture_list_reads_the_given_that_filled_it_and_not_the_labels_in_it() {
    let mut whole = json!({
        "text": {"en": "How many dice are there?"}, "answer": "3", "given": {"rolls": [2, 5, 6]},
        "figure": {"dice": "{given.rolls}"}, "check": "len(figure.dice)"
    });
    passes(pack(whole.clone()));
    whole["_figure_template"] = whole["figure"].clone();
    whole["figure"] = json!({"dice": [2, 5, 6]});
    passes(pack(whole));
    doubted(json!({
        "text": {"en": "How many dice are there?"}, "answer": "2", "given": {"first": 4, "other": 6},
        "figure": {"dice": [4, 6]}, "_figure_template": {"dice": ["{given.first}", "{given.other}"]},
        "check": "len(figure.dice)"
    }), "gives first and other, and no check reads them");
}

#[test]
fn a_trap_that_gives_several_mistakes_as_one_list_is_refused() {
    let sum = |trap: Value| json!({"text": {"en": "Add {given.a} and {given.b}."}, "answer": "7/12", "given": {"a": "1/4", "b": "1/3"},
                                   "check": "F(given.a) + F(given.b)", "trap": trap});
    let tops = "let a = Fraction(given.a)\nlet b = Fraction(given.b)\n(a.top + b.top) / (a.bottom + b.bottom)";
    let product = "let a = Fraction(given.a)\nlet b = Fraction(given.b)\n(a.top + b.top) / (a.bottom * b.bottom)";
    fails(
        sum(json!("let a = Fraction(given.a)\nlet b = Fraction(given.b)\n[(a.top + b.top) / (a.bottom + b.bottom), (a.top + b.top) / (a.bottom * b.bottom)]")),
        "trap gives 2 answers, 2/7, 1/6, where the answer is one. One mistake leads to one answer. For several known mistakes, \
         give each a table of its own: [[problem.trap]]",
    );
    fails(sum(json!("[F(given.b) + F(given.a), F(given.a) * F(given.b)]")), "where the answer is one, and one of them is the right answer.");
    // Each mistake in a table of its own is what the key prints.
    let two = result(&pack(sum(json!([{"gives": tops, "mistake": {"en": "adds the tops and adds the bottoms"}},
                                      {"gives": product, "mistake": {"en": "adds the tops over the product of the bottoms"}}]))));
    assert!(two.ok && two.doubts.is_empty(), "{:?} {:?}", two.errors, two.doubts);
    assert_eq!(two.traps, vec![json!("2/7"), json!("1/6")]);
    // One mistake that leads to several answers is one table, and an answer of several takes a trap of as many.
    passes(pack(json!({"text": {"en": "Solve x^2 - {given.b}x = 0, where x is not 0."}, "given": {"b": 5}, "answer": "5",
                       "check": "filter(P(1, -given.b, 0).roots(), \"x\", x != 0)[0]",
                       "trap": [{"gives": "P(1, -given.b, 0).roots()", "mistake": {"en": "keeps the solution that is ruled out"}}]})));
    passes(pack(json!({"text": {"en": "Solve x^2 - {given.b}x = 0."}, "given": {"b": 5}, "answer": "0, 5",
                       "check": "P(1, -given.b, 0).roots()", "trap": "[0, -given.b]"})));
}

#[test]
fn an_answer_typed_in_each_language_or_in_pieces_is_written_down() {
    let day = |check: &str| {
        pack_with(
            json!({"langs": ["en", "es"]}),
            json!({"text": {"en": "Today is Monday. What day is it in {given.more} days?", "es": "Hoy es lunes. ¿Qué día será en {given.more} días?"},
                   "given": {"more": 4}, "show_as": "text", "answer": {"en": "Friday", "es": "viernes"}, "check": check}),
        )
    };
    fails_in(day(r#"if language == "es" { "viernes" } else { "Friday" }"#), "check only writes the answer down");
    fails_in(day("extra(given.more)\nif language == \"es\" { \"viernes\" } else { \"Friday\" }"), "check works something out and then returns something else");
    fails_in(day(r#"["Friday", "viernes"][if language == "es" { 1 } else { 0 }]"#), "check only writes the answer down");
    // Each language's list of days, read with the problem's number, is work.
    passes(day(
        "let days = if language == \"es\" { [\"domingo\", \"lunes\", \"martes\", \"miércoles\", \"jueves\", \"viernes\", \"sábado\"] } \
         else { [\"Sunday\", \"Monday\", \"Tuesday\", \"Wednesday\", \"Thursday\", \"Friday\", \"Saturday\"] }\ndays[mod(1 + given.more, known(7))]",
    ));
    // A comparison of the problem's own numbers decides between words: that is work.
    passes(pack(json!({"text": {"en": "Lila completes 18 of her 30 passes. Omar completes 20 of his 35 passes. Who has the better rate?"},
                       "answer": "Lila", "check": r#"if 18 / 30 > 20 / 35 { "Lila" } else { "Omar" }"#, "given": null})));
    let typed = |text: &str, answer: &str, check: &str| json!({"text": {"en": text}, "answer": answer, "show_as": "text", "check": check, "given": null});
    fails(typed("Integrate 3x^2 - 4x + 4.", "x^3 - 2x^2 + 4x + C", r#"join(["x^3 - 2x^2 + 4x", "+ C"], " ")"#), "only writes the answer down");
    fails(typed("Is 7 odd?", "yes", r#"join(["", "yes"], "")"#), "only writes the answer down");
    passes(pack(json!({"text": {"en": "A line has slope {given.m} and passes through (0, 7). Write its equation."}, "given": {"m": 2},
                       "answer": "y = 2x + 7", "show_as": "text", "check": r#"join(["y = ", given.m, "x + ", 7], "")"#})));
}

#[test]
fn several_of_the_problems_own_numbers_asked_for_in_another_form_are_handed_back_as_a_list() {
    let each = |text: Value, answer: &str, check: &str| json!({"text": text, "answer": answer, "check": check, "given": null});
    for (text, answer, check) in [
        ("Write each as a decimal: 1/2, 3/4 and 5/8.", "0.5, 0.75, 0.625", "[F(1, 2), F(3, 4), F(5, 8)]"),
        ("Write 0.35 and 0.6 as fractions.", "7/20, 3/5", r#"[F("0.35"), F("0.6")]"#),
        ("What are 1/4 and 1/2 as percents?", "25%, 50%", "[F(1, 4), F(1, 2)]"),
        ("Write these 3 fractions in simplest form: 2/4, 3/5, 6/8.", "1/2, 3/5, 3/4", "[F(2, 4), F(3, 5), F(6, 8)]"),
    ] {
        passes(pack(each(json!({"en": text}), answer, check)));
    }
    passes(pack_with(json!({"langs": ["en", "es"]}),
        each(json!({"en": "Write 1/2 and 3/4 as decimals.", "es": "Escribe 1/2 y 3/4 como decimales."}), "0.5, 0.75", "[F(1, 2), F(3, 4)]")));
    // The same writing back, another number in the problem, a number it does not state, something to work out, a
    // list that leaves one out, and a language that states others are the answer written down.
    for (text, answer, check) in [
        ("Write each as a decimal: 1/2, 3/4 and 5/8.", "1/2, 3/4, 5/8", "[F(1, 2), F(3, 4), F(5, 8)]"),
        ("Ana has 1/2 of a pie and Ben has 3/4. Each eats 5 slices. Write each as a decimal.", "0.5, 0.75", "[F(1, 2), F(3, 4)]"),
        ("Write each as a decimal: 1/2 and 3/4.", "0.5, 0.8", "[F(1, 2), F(4, 5)]"),
        ("Add 1/4 to 1/4, and 1/4 to 1/2.", "1/2, 3/4", "[F(1, 2), F(3, 4)]"),
        ("Two numbers add to 10 and differ by 4.", "7, 3", "[7, 3]"),
        ("Write each as a decimal: 1/2, 3/4 and 5/8.", "0.5, 0.75", "[F(1, 2), F(3, 4)]"),
    ] {
        fails(each(json!({"en": text}), answer, check), "check only writes the answer down");
    }
    fails_in(pack_with(json!({"langs": ["en", "es"]}),
        each(json!({"en": "Write 1/2 and 3/4 as decimals.", "es": "Escribe 1/2 y 3/5 como decimales."}), "0.5, 0.75", "[F(1, 2), F(3, 4)]")),
        "check only writes the answer down");
}

#[test]
fn a_number_hidden_in_a_texts_length_is_used_and_a_fields_name_is_not() {
    let weeks = |check: &str| json!({"text": {"en": "How many days are in {given.w} weeks?"}, "given": {"w": 3}, "answer": "21", "check": check});
    doubted(weeks(r#"given.w * len("sevenss")"#), r#"check uses 7 (written len("sevenss")), which the problem does not state"#);
    // The name of a field is a name, as the place a list is read at is: only the 7 is a number the check uses.
    let r = result(&pack(weeks("let table = record(\"week 9\", 7)\ngiven.w * table[\"week 9\"]")));
    assert!(r.ok, "{:?}", r.errors);
    assert_eq!(r.doubts.len(), 1, "{:?}", r.doubts);
    assert!(r.doubts[0].starts_with("check uses 7, which the problem does not state."), "{:?}", r.doubts);
    passes(pack(weeks("let table = record(\"week 9\", known(7))\ngiven.w * table[\"week 9\"]")));
}

#[test]
fn a_known_fact_the_kit_holds_is_held_to_what_it_says() {
    let each = |text: &str, answer: &str, check: &str| json!({"text": {"en": text}, "given": {"n": 4}, "answer": answer, "check": check});
    fails(
        each("How many cents is {given.n} nickels?", "40", r#"given.n * known(10, "cents in a nickel")"#),
        r#"known(10, "cents in a nickel"): a nickel is 5 cents. The kit looks it up: coin("nickel")."#,
    );
    fails(
        each("How many ounces are in {given.n} pounds?", "56", r#"given.n * known(14, "ounces in a pound")"#),
        r#"known(14, "ounces in a pound"): 1 lb is 16 oz. Use that number, or have the kit turn one into the other: unit(qty(1, "lb"), "oz")."#,
    );
    // The fact as the kit holds it, or turned over, and a fact the kit does not hold, are taken as said.
    passes(pack(each("How many cents is {given.n} nickels?", "20", r#"given.n * known(5, "cents in a nickel")"#)));
    passes(pack(each("How many ounces are in {given.n} pounds?", "64", r#"given.n * known(16, "ounces in a pound")"#)));
    passes(pack(each("How many pounds are {given.n} ounces?", "1/4", r#"given.n * known(1/16, "pounds in an ounce")"#)));
    passes(pack(each("How many legs do {given.n} spiders have?", "32", r#"given.n * known(8, "legs on a spider")"#)));
}

#[test]
fn a_statement_of_logic_typed_apart_from_the_printed_one_is_doubted() {
    let always = |answer: &str, check: &str| {
        json!({"text": {"en": r"Is \((p \land q) \to p\) true whatever p and q are?"}, "answer": answer, "show_as": "text", "check": check, "given": null})
    };
    doubted(
        always("no", r#"if Logic("(p or q) -> p").always() { "yes" } else { "no" }"#),
        "check writes (p or q) -> p, and the problem prints (p ∧ q) → p: another statement. Give it once, in a given, and the words \
         and the check read the same one: {given.s} in the text and Logic(given.s) in the check.",
    );
    // The same statement typed with words, or one in other letters, which is something else, is left as it is.
    passes(pack(always("yes", r#"if Logic("(p and q) -> p").always() { "yes" } else { "no" }"#)));
    passes(pack(always("no", r#"if Logic("(p and r) -> r").always() { "no" } else { "no" }"#)));
}

#[test]
fn a_decimal_asked_for_where_the_check_gives_one_that_never_ends_says_to_round_it() {
    let share = |answer: &str| {
        json!({"text": {"en": "Share {given.a} pizza among {given.b} friends. Write each share as a decimal."}, "given": {"a": 1, "b": 3},
               "answer": answer, "show_as": "decimal", "check": "F(given.a, given.b)"})
    };
    let says = "The problem asks for a decimal (show_as = \"decimal\"), and 1/3 has none that ends. Round it in the check to the place \
                the problem names, as rounded(value, 0.01) for hundredths, or write its digits repeating with show_as = \"repeating\".";
    fails(share("1/3"), says);
    fails(share("0.33"), says);
    passes(pack(json!({"text": {"en": "Share {given.a} pizza among {given.b} friends. Write each share as a decimal."}, "given": {"a": 1, "b": 3},
                       "answer": "0.33", "show_as": "decimal", "check": "rounded(F(given.a, given.b), 0.01)"})));
}

#[test]
fn an_answer_in_a_languages_own_digits_says_how_the_pack_reads_them() {
    let hall = |numbers: Value| {
        pack_with(
            json!({"langs": ["ar"], "numbers": numbers}),
            json!({"text": {"ar": "في القاعة {given.rows} صفوف من {given.per_row} كراسي. كم كرسيًا؟"}, "answer": "٤٢"}),
        )
    };
    fails_in(
        hall(json!({})),
        "If that is how the pack's language writes its numbers, the pack says so and they are read that way: [numbers.ar] with \
         digits = \"٠١٢٣٤٥٦٧٨٩\".",
    );
    passes(hall(json!({"ar": {"digits": "٠١٢٣٤٥٦٧٨٩"}})));
}

#[test]
fn a_written_fraction_stated_in_latex_is_typeset_or_refused() {
    let over = |answer: &str, show_as: Option<&str>| {
        json!({"text": {"en": "Write 3/4 with denominator {given.d}."}, "given": {"d": 12}, "answer": answer, "show_as": show_as,
               "check": "Fraction(3, 4).over(given.d)"})
    };
    fails(over(r"\frac{9}{12}", None), r#"The answer \frac{9}{12} is written in LaTeX. Add show_as = "math", so the key typesets it."#);
    fails(over(r"\frac{9}{12}", Some("fraction")), r#"The answer \frac{9}{12} is written in LaTeX."#);
    passes(pack(over(r"\frac{9}{12}", Some("math"))));
    passes(pack(over("9/12", None)));
    // Text a check puts together is the answer as it is written.
    let coded = json!({"text": {"en": "Write 3/4 with denominator {given.d}."}, "given": {"d": 12}, "answer": r"\frac{9}{12}",
                       "check": r#"join(["\\frac{", 3 * 3, "}{", given.d, "}"], "")"#});
    fails(coded.clone(), r#"The answer \frac{9}{12} is written in LaTeX."#);
    // A number the check works out is printed from its value, however it is stated.
    passes(pack(json!({"text": {"en": "Write {given.a}/{given.b} in simplest form."}, "given": {"a": 9, "b": 12}, "answer": r"\frac{3}{4}",
                       "check": "F(given.a, given.b)"})));
}

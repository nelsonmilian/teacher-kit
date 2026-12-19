use math_engine_schema::{check_pack, Pack};
use serde_json::{json, Value};

fn checks(item: Value) -> bool {
    let mut problem = json!({"id":"q", "level":"practice", "text":{"en":"Find 3 divided by 4."},
                            "check":"3 / 4", "answer":"3/4"});
    problem
        .as_object_mut()
        .unwrap()
        .extend(item.as_object().unwrap().clone());
    let pack: Pack = serde_json::from_value(json!({"checker":"dsl","langs":["en"],"problem":[problem]})).unwrap();
    let report = check_pack(&pack);
    if !report.ok {
        eprintln!("{report:?}");
    }
    report.ok
}

#[test]
fn answer_form_checks_the_printed_key_without_changing_the_number() {
    assert!(checks(json!({"response":{"kind":"fraction","simplified":true}})));
    assert!(checks(
        json!({"answer":"9/12","response":{"kind":"fraction","denominator":12}})
    ));
    assert!(checks(json!({"answer":"0.75","response":{"kind":"decimal"}})));
    assert!(!checks(
        json!({"answer":"9/12","response":{"kind":"fraction","denominator":8}})
    ));
    assert!(!checks(json!({"response":{"kind":"decimal"}})));
    assert!(!checks(
        json!({"answer":"9/12","response":{"kind":"fraction","simplified":true}})
    ));
    assert!(!checks(json!({"response":{"kind":"fraction","denominator":0}})));
}

#[test]
fn explicit_signs_are_units_in_exact_and_approximate_answers() {
    for (unit, good, bad) in [("¢", "47¢", "$47"), ("$", "$47", "47¢"), ("°", "47°", "$47")] {
        for near in [false, true] {
            let answer = |s: &str| {
                let mut row = json!({"text":{"en":"Combine 25 and 22."}, "answer":s,
                    "check":format!("qty(25, \"{unit}\") + qty(22, \"{unit}\")")});
                if near {
                    row["within"] = json!("0.01");
                }
                checks(row)
            };
            assert!(answer(good), "{good}");
            assert!(!answer(bad), "{bad}");
        }
    }
}

#[test]
fn a_rational_equation_keeps_every_restriction_of_its_original_denominator() {
    // The check is handed the top and the bottom as they are written: a key that keeps a hole is refused.
    let test = |answer: &str, check: &str| {
        checks(json!({"answer":answer,"check":check,"response":{"kind":"set"},
                      "text":{"en":"Use 1, 2, 3, 4, 5 and 6."}}))
    };
    // (x - 3)²/(x - 3) = 0 and (x - 3)⁴/(x - 3)³ = 0: 3 is excluded, so nothing solves either.
    for (top, bottom) in [("P(1, -3).pow(2)", "P(1, -3)"), ("P(1, -3).pow(4)", "P(1, -3).pow(3)")] {
        let ratio = format!("solve(\"ratio\", {top}, {bottom}, 0)");
        assert!(!test("3", &ratio));
        assert!(test("∅", &ratio));
    }
    // (x - 2)(x - 3)/(x - 3) = 0 is solved by 2 alone; the product alone by both.
    let product = "P(1, -2).mul(P(1, -3))";
    assert!(test("2", &format!("solve(\"ratio\", {product}, P(1, -3), 0)")));
    assert!(!test("2, 3", &format!("solve(\"ratio\", {product}, P(1, -3), 0)")));
    assert!(test("3, 2", &format!("solve({product})")));
    // The hole itself is where the original is undefined, at the value the cancelled form takes there.
    let hole = format!("holes({product}, P(1, -3))");
    assert!(checks(json!({"answer":"(3, 1)","check":hole,"text":{"en":"Use 1, 2 and 3."}})));
    assert!(!checks(json!({"answer":"(2, 0)","check":hole,"text":{"en":"Use 1, 2 and 3."}})));
}

#[test]
fn math_is_a_generated_lessons_alone() {
    for math in [json!({"operation":"evaluate","statement":["Rational",3,4]}),
                 json!({"operation":"solve","variable":"x","domain":"real","statement":["Equal","x",0]})] {
        let pack = json!({"checker":"dsl","langs":["en"],"problem":[{"id":"q","level":"practice","math":math,
                          "text":{"en":"Find 3 divided by 4."},"check":"3 / 4","answer":"3/4"}]});
        let said = serde_json::from_value::<Pack>(pack).unwrap_err().to_string();
        assert!(said.contains("unknown variant"), "{said}");
    }
}

#[test]
fn language_marks_belong_to_the_key_or_the_translation_that_owns_it() {
    let localized = |langs, answer, within| {
        let pack: Pack = serde_json::from_value(json!({
            "checker":"dsl", "langs":langs, "numbers":{"es":{"decimal":",","thousands":"."}},
            "problem":[{"id":"n","level":"practice","answer":answer,"within":within,
                        "check":"2500 * 5","text":{"en":"Walk 2500 steps 5 times.","es":"Camina 2500 pasos 5 veces."}}]
        }))
        .unwrap();
        check_pack(&pack).ok
    };
    assert!(localized(json!(["es", "en"]), json!("12.500"), Value::Null));
    assert!(localized(json!(["en", "es"]), json!("12,500"), json!("0.01")));
    assert!(localized(
        json!(["es", "en"]),
        json!({"en":"12,500","es":"12.500"}),
        json!("0,01")
    ));
    assert!(!localized(
        json!(["es", "en"]),
        json!({"en":"12,501","es":"12.500"}),
        json!("0,01")
    ));
}

#[test]
fn duplicate_set_members_and_conflicting_signs_do_not_count_as_equivalent() {
    assert!(!checks(
        json!({"answer":"2, 4/2", "check":"[1+1, 4/2]", "response":{"kind":"set"}})
    ));
    assert!(checks(
        json!({"text":{"en":"Combine 25 and 22."},"answer":"47¢","choices":["47¢","$47","48¢"], "check":"qty(25+22, \"¢\")"})
    ));
    assert!(!checks(
        json!({"text":{"en":"Combine 25 and 22."},"answer":"47¢","choices":["47¢","47.0¢","48¢"], "check":"qty(25+22, \"¢\")"})
    ));
    assert!(!checks(
        json!({"text":{"en":"Combine 25 and 22."},"answer":"47¢, $47", "check":"[qty(25+22, \"¢\"),qty(25+22, \"¢\")]"})
    ));
}

#[test]
fn an_unmarked_set_member_inherits_its_unit() {
    for answer in ["47¢, 47", "47, 47¢"] {
        assert!(!checks(json!({"text":{"en":"Combine 25 and 22."}, "answer":answer,
            "check":"[qty(25+22, \"¢\"),qty(25+22, \"¢\")]", "response":{"kind":"set"}})));
    }
}

#[test]
fn a_percent_is_not_a_money_or_angle_choice() {
    for answer in ["$0.40", "0.4°"] {
        let choice = |choices| {
            checks(json!({"text":{"en":"Take 4 divided by 10."},
            "answer":answer, "choices":choices, "check":"4/10"}))
        };
        assert!(choice(json!(["40%", answer, "0.5"])));
        assert!(!choice(json!(["40%", "0.5"])));
    }
}

/// One problem of a pack in the kit's math language, checked, as the report says it.
fn reported(item: Value) -> Value {
    let pack: Pack = serde_json::from_value(json!({"checker":"dsl","langs":["en"],"problem":[item]})).unwrap();
    serde_json::to_value(&check_pack(&pack).results[0]).unwrap()
}

#[test]
fn what_a_trap_gives_is_written_the_way_the_answer_is_stated_and_reported_as_a_number() {
    // What the report says a trap gives, for an answer stated one way and a mistake that leads to wrong.
    let gap = |answer: &str, right: &str, wrong: &str| {
        let said = reported(json!({"id":"q", "level":"practice", "answer":answer,
            "text":{"en":"Work it out from {given.a}, {given.b}, {given.c} and {given.d}."},
            "given":{"a":right.split('/').next().unwrap().parse::<i64>().unwrap(), "b":right.split('/').nth(1).unwrap_or("1").parse::<i64>().unwrap(),
                     "c":wrong.split('/').next().unwrap().parse::<i64>().unwrap(), "d":wrong.split('/').nth(1).unwrap_or("1").parse::<i64>().unwrap()},
            "check":"given.a / given.b", "trap":"given.c / given.d"}));
        assert_eq!(said["ok"], json!(true), "{said}");
        (said["traps"][0].as_str().unwrap().to_string(), said["trap_numbers"][0].clone())
    };
    // A percent beside a percent, money beside money, a mixed number beside a mixed number, a decimal beside a decimal.
    assert_eq!(gap("75%", "3/4", "3/20"), ("15%".to_string(), json!("3/20")));
    assert_eq!(gap("75%", "3/4", "4"), ("400%".to_string(), json!("4")));
    assert_eq!(gap("$2.10", "21/10", "127/20"), ("$6.35".to_string(), json!("127/20")));
    assert_eq!(gap("4 1/4", "17/4", "33/8"), ("4 1/8".to_string(), json!("33/8")));
    assert_eq!(gap("0.75", "3/4", "1/8"), ("0.125".to_string(), json!("1/8")));
    // A fraction and a whole number are written as the engine writes any number.
    assert_eq!(gap("3/4", "3/4", "1/8").0, "1/8");
    assert_eq!(gap("3", "3", "33/8").0, "33/8");
    // A trap that gives no plain number reports none: the page prints what the engine wrote.
    let roots = reported(json!({"id":"q", "level":"practice", "answer":"2, 3", "text":{"en":"Solve \\(x^2 - 5x + 6 = 0\\)."},
        "given":{"e":"x^2 - 5x + 6", "f":"x^2 + 5x + 6"}, "check":"solve(P(given.e))", "trap":"solve(P(given.f))"}));
    assert_eq!(roots["traps"], json!(["-3, -2"]), "{roots}");
    assert_eq!(roots.get("trap_numbers"), None, "{roots}");
}

#[test]
fn the_facts_a_check_takes_as_known_are_reported_each_once() {
    let said = reported(json!({"id":"q", "level":"practice", "answer":"70",
        "text":{"en":"Two angles of a triangle are {given.a}° and {given.b}°. What is the third?"}, "given":{"a":50, "b":60},
        "check":"known(180, \"degrees in a triangle\") - given.a - given.b",
        "cross_check":"let both = given.a + given.b\nknown(180, \"degrees in a triangle\") - both + 0 * known(60)"}));
    assert_eq!(said["ok"], json!(true), "{said}");
    assert_eq!(said["known"], json!(["180 (degrees in a triangle)", "60"]), "{said}");
    // A check that marks nothing reports nothing.
    let plain = reported(json!({"id":"q", "level":"practice", "answer":"110", "text":{"en":"Add {given.a} and {given.b}."},
        "given":{"a":50, "b":60}, "check":"given.a + given.b"}));
    assert_eq!(plain.get("known"), None, "{plain}");
    // Where answers vary, the check that tests the answer says its facts too.
    let varies = reported(json!({"id":"q", "level":"practice", "answer":"45", "varies":true, "wrong":["75"],
        "text":{"en":"Name a number of minutes less than an hour and more than {given.a}."}, "given":{"a":30},
        "check":"answer > given.a && answer < known(60, \"minutes in an hour\")"}));
    assert_eq!(varies["ok"], json!(true), "{varies}");
    assert_eq!(varies["known"], json!(["60 (minutes in an hour)"]), "{varies}");
}

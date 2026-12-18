//! What a check gives has to be an answer the key prints, and has to be worked out: the rules the page engine's
//! checker held and the cutover to the math engine found missing, each as a small pack, with the words that tell the
//! author what to write instead.

use math_engine_schema::{check_pack, ItemCheckResult, Pack};
use serde_json::{json, Value};

/// A one-problem pack in English: 6 rows of 7 chairs, and the problem's own fields on top (null takes one away).
fn pack(problem: Value) -> Pack {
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
    serde_json::from_value(json!({"problem": [p]})).expect("a pack")
}

fn result(problem: Value) -> ItemCheckResult {
    let report = check_pack(&pack(problem));
    assert!(report.schema_errors.is_empty(), "{:?}", report.schema_errors);
    report.results.into_iter().next().unwrap()
}

/// Refused, with a note that has each of the words in it.
#[track_caller]
fn fails(problem: Value, words: &[&str]) {
    let r = result(problem);
    assert!(!r.ok, "passed where it should fail for {words:?}: {r:?}");
    assert!(
        r.errors.iter().any(|e| words.iter().all(|w| e.contains(w))),
        "failed, but not with {words:?}: {:?}",
        r.errors
    );
}

/// Taken, with nothing to look at again.
#[track_caller]
fn passes(problem: Value) {
    let r = result(problem);
    assert!(r.ok && r.doubts.is_empty(), "errors {:?}, doubts {:?}", r.errors, r.doubts);
}

/// Taken, whatever it is doubted for.
#[track_caller]
fn taken(problem: Value) -> ItemCheckResult {
    let r = result(problem);
    assert!(r.ok, "refused: {:?}", r.errors);
    r
}

#[test]
fn true_or_false_is_an_answer_only_where_answers_vary_or_the_pack_says_it_is_a_word() {
    let compare = json!({
        "text": {"en": "Is {given.rows} more than {given.per_row}? Answer true or false."},
        "answer": "false",
        "check": "given.rows > given.per_row"
    });
    fails(compare.clone(), &["check gives true or false (false)", "only where answers vary (varies = true)", "if given.a > given.b { \"yes\" } else { \"no\" }", "show_as = \"text\""]);
    // A list of them is refused the same way, and a trap is held to it too.
    fails(json!({"answer": "false, true", "check": "[given.rows > given.per_row, given.rows < given.per_row]"}), &["check gives true or false (false, true)"]);
    fails(json!({"answer": "yes", "check": "if given.rows > given.per_row { \"yes\" } else { \"no\" }", "trap": "given.rows > 1"}), &["trap gives true or false (true)"]);
    // The words stated as text, and a word the check chooses, are answers.
    let mut text = compare;
    text["show_as"] = json!("text");
    passes(text);
    passes(json!({"text": {"en": "Is {given.rows} more than {given.per_row}?"}, "answer": "no", "check": "if given.rows > given.per_row { \"yes\" } else { \"no\" }"}));
}

#[test]
fn keep_takes_one_value_and_not_a_list() {
    fails(
        json!({"check": "keep(\"both\", [given.rows, given.per_row])\ngiven.rows * given.per_row"}),
        &["keep(\"both\", ...) takes one value, not a list", "keep(\"both_1\", ...), keep(\"both_2\", ...)"],
    );
    passes(json!({"check": "keep(\"rows\", given.rows)\nkeep(\"each\", given.per_row)\ngiven.rows * given.per_row"}));
}

#[test]
fn an_empty_list_is_no_answer_and_the_check_says_there_is_none_in_words() {
    let mode = json!({"text": {"en": "Find the mode of 1, 2 and 3."}, "given": {"data": [1, 2, 3]}, "answer": "no mode", "check": "Data(given.data).mode()"});
    fails(mode.clone(), &["check gives an empty list", "if len(modes) == 0 { \"no mode\" } else { modes }", "stated ∅"]);
    let mut stated_empty = mode.clone();
    stated_empty["answer"] = json!("∅");
    fails(stated_empty, &["check gives an empty list"]);
    let mut said = mode;
    said["check"] = json!("let modes = Data(given.data).mode()\nif len(modes) == 0 { \"no mode\" } else { modes }");
    passes(said);
    // Solutions that are none are the empty set, and that is an answer.
    passes(json!({"text": {"en": "Solve x^2 + {given.c} = 0 over the real numbers."}, "given": {"c": 1}, "answer": "∅", "check": "solve(P(1, 0, given.c))"}));
}

#[test]
fn a_list_of_lists_is_refused_and_groups_are_named_for_what_it_meant() {
    let nested = json!({"answer": "6, 7, 42", "check": "[[given.rows, given.per_row], [given.rows * given.per_row]]"});
    fails(nested, &["check gives a list of lists", "not other lists", "Groups([[1, 4], [2, 5]]), stated 1, 4; 2, 5"]);
    // No note says the two are the same and different: "states 3, 5, 8 but check gives 3, 5, 8".
    let r = result(json!({"answer": "6, 7, 42", "check": "[[given.rows, given.per_row], [given.rows * given.per_row]]"}));
    assert!(!r.errors.iter().any(|e| e.contains("The pack states")), "{:?}", r.errors);
    passes(json!({"answer": "6, 7; 42", "check": "Groups([[given.rows, given.per_row], [given.rows * given.per_row]])"}));
}

#[test]
fn text_that_reads_as_a_number_is_printed_as_one_unless_the_pack_says_it_is_text() {
    let date = json!({
        "text": {"en": "A meeting is on day {given.d} of month {given.m}. Write the date as month/day."},
        "given": {"m": 6, "d": 12},
        "answer": "6/12",
        "check": "join([given.m, given.d], \"/\")"
    });
    fails(date.clone(), &["check gives the text \"6/12\"", "the fraction 6 over 12", "add show_as = \"text\"", "return it as one"]);
    let binary = json!({
        "text": {"en": "Write {given.n} in base 2."},
        "given": {"n": 45, "places": 6},
        "answer": "101101",
        "check": "join(map(range(given.places), \"k\", mod(floor(given.n / 2 ^ (given.places - 1 - k)), 2)), \"\")"
    });
    fails(binary.clone(), &["check gives the text \"101101\"", "101,101", "a numeral in another base, add show_as = \"text\""]);
    for mut text in [date, binary] {
        text["show_as"] = json!("text");
        passes(text);
    }
    // Text that prints as it is written needs nothing.
    passes(json!({"text": {"en": "How many rows are there? There are {given.rows}."}, "given": {"rows": 6}, "answer": "6", "check": "join([given.rows], \"\")"}));
}

#[test]
fn a_number_put_together_as_text_is_told_to_be_returned_as_the_number() {
    let third = json!({"text": {"en": "Two angles of a triangle are {given.a}° and {given.b}°. What is the third angle?"}, "given": {"a": "48.5", "b": 60}, "answer": "71.5°"});
    let mut joined = third.clone();
    joined["check"] = json!("join([known(180) - given.a - given.b, \"°\"], \"\")");
    fails(joined, &["The pack states 71.5° but check gives 143/2°.", "check gives it as text", "Return the number itself"]);
    let mut number = third;
    number["check"] = json!("known(180) - given.a - given.b");
    taken(number);
    // Not where the value differs, nor against a bare fraction, which against 6/12 may be a date.
    let r = result(json!({"answer": "0.6", "given": {"a": 2}, "check": "join([given.a - 1, given.a], \"/\")"}));
    assert!(r.errors.iter().all(|e| !e.contains("Return the number itself")), "{:?}", r.errors);
    let r = result(json!({"answer": "1/2", "given": {"m": 6, "d": 12}, "check": "join([given.m, given.d], \"/\")"}));
    assert!(r.errors.iter().all(|e| !e.contains("Return the number itself")), "{:?}", r.errors);
}

#[test]
fn rounding_a_number_written_rounded_already_works_nothing_out() {
    let log = json!({"text": {"en": "Evaluate log 6. Round to three decimal places."}, "given": null, "answer": "0.778", "show_as": "decimal"});
    let mut written = log.clone();
    written["check"] = json!("rounded(0.778, 0.001)");
    fails(written, &["check only writes the answer down"]);
    let mut worked = log;
    worked["check"] = json!("rounded(log(6, 10), 0.001)");
    passes(worked);
    // Rounding a number to a place it does not stop at is rounding.
    taken(json!({"text": {"en": "Round 0.7777 to the nearest 0.001."}, "given": null, "answer": "0.778", "check": "rounded(0.7777, 0.001)"}));
    // Not a gap: a given read, rounded or not, counts as read, as given.x alone does, here and in the page engine.
    passes(json!({"text": {"en": "A table gives {given.x}. Round it to three places."}, "given": {"x": "0.778"}, "answer": "0.778", "show_as": "decimal", "check": "rounded(given.x, 0.001)"}));
}

#[test]
fn an_answer_of_any_kind_built_only_from_what_is_written_is_written_down() {
    for (text, answer, check) in [
        ("Write p and q in symbols.", "p \\land q", "Logic(\"p and q\")"),
        ("Write: x is more than 3.", "x > 3", "Inequality(P(\"x\"), \">\", 3)"),
        ("Solve x + 3 = 8.", "x = 5", "Equation(P(\"x\"), 5)"),
        ("Two numbers add to 10 and differ by 4.", "7, 3", "AnyOrder([7, 3])"),
        ("List the odd numbers below 6.", "{1, 3, 5}", "SetOf([1, 3, 5])"),
        ("Write 9/12 as it is.", "9/12", "Fraction(9, 12)"),
    ] {
        fails(json!({"text": {"en": text}, "given": null, "answer": answer, "show_as": "math", "check": check}), &["check only writes the answer down"]);
    }
    // A statement of logic typed in is told how to give it once.
    fails(
        json!({"text": {"en": "Write p and q in symbols."}, "given": null, "answer": "p \\land q", "show_as": "math", "check": "Logic(\"p and q\")"}),
        &["only writes the answer down", "Logic(given.s) in the check"],
    );
    // The same kinds built from the problem's own numbers, or worked on, are work: a part read off one too.
    passes(json!({"text": {"en": "How many different letters are in the word BALLOON?"}, "given": null, "answer": "5", "check": "SetOf([\"B\", \"A\", \"L\", \"L\", \"O\", \"O\", \"N\"]).size"}));
    passes(json!({"text": {"en": "Solve x + {given.a} = {given.b}."}, "given": {"a": 3, "b": 8}, "answer": "x = 5", "show_as": "math", "check": "Equation(P(\"x\"), given.b - given.a)"}));
    passes(json!({"text": {"en": "Is \\((p \\land q) \\to p\\) true whatever p and q are?"}, "given": null, "answer": "yes", "show_as": "text", "check": "if Logic(\"(p and q) -> p\").always() { \"yes\" } else { \"no\" }"}));
    // Not a gap: 7 / 5 divides, as F(7).div(5) did in the page engine, and only the numbers it types are doubted.
    let r = taken(json!({"text": {"en": "Add 3/5 and 4/5."}, "given": null, "answer": "7/5", "check": "7 / 5"}));
    assert!(r.doubts.iter().any(|d| d.contains("check uses 7")), "{:?}", r.doubts);
    fails(json!({"text": {"en": "Add 3/5 and 4/5."}, "given": null, "answer": "7/5", "check": "F(7, 5)"}), &["check only writes the answer down"]);
}

#[test]
fn an_expression_typed_whole_is_told_to_be_given_once() {
    fails(
        json!({"text": {"en": "Simplify \\(3(2x - 4) + 5x\\)."}, "given": null, "answer": "11x + 12", "show_as": "math", "check": "P(\"3(2x + 4) + 5x\")"}),
        &["check only writes the answer down", "e = \"3(2x - 4) + 5x\" under [problem.given]", "P(given.e) in the check"],
    );
    // A letter to build with is not an expression typed whole.
    let r = result(json!({"text": {"en": "Solve x + 3 = 8."}, "given": null, "answer": "x = 5", "show_as": "math", "check": "Equation(P(\"x\"), 5)"}));
    assert!(r.errors.iter().all(|e| !e.contains("P(given.e)")), "{:?}", r.errors);
}

#[test]
fn an_answer_stated_with_its_letter_against_a_number_is_told_how_to_state_it() {
    let solve = json!({"text": {"en": "Solve x + {given.a} = {given.b}."}, "given": {"a": 3, "b": 8}, "check": "given.b - given.a"});
    let mut lettered = solve.clone();
    lettered["answer"] = json!("x = 5");
    fails(lettered, &["The pack states x = 5 but check gives 5. The value is the same.", "check returns Equation(P(\"x\"), value)", "state answer = \"5\""]);
    let mut greek = solve.clone();
    greek["answer"] = json!("\\theta = 5");
    fails(greek, &["Equation(P(\"\\\\theta\"), value)"]);
    // A value that is not the same is only wrong.
    let mut wrong = solve.clone();
    wrong["answer"] = json!("x = 6");
    let r = result(wrong);
    assert!(!r.ok && r.errors.iter().all(|e| !e.contains("The value is the same")), "{:?}", r.errors);
    let mut plain = solve;
    plain["answer"] = json!("5");
    passes(plain);
}

#[test]
fn a_list_stated_in_another_order_is_told_the_order_the_check_builds() {
    let order = json!({"text": {"en": "Write {given.a} and {given.b} from least to greatest."}, "given": {"a": 7, "b": 3}, "check": "[min(given.a, given.b), max(given.a, given.b)]"});
    let mut turned = order.clone();
    turned["answer"] = json!("7, 3");
    fails(turned, &["The pack states 7, 3 and check gives 3, 7: the same answers in another order", "State them in that order", "AnyOrder([a, b])"]);
    let mut right = order;
    right["answer"] = json!("3, 7");
    passes(right);
    // Another list altogether is only wrong, and so is one built with its order as the answer, said as the pack
    // writes its numbers.
    let r = result(json!({"given": {"a": 7, "b": 3}, "answer": "7, 4", "check": "[min(given.a, given.b), max(given.a, given.b)]"}));
    assert!(r.errors.iter().all(|e| !e.contains("another order")), "{:?}", r.errors);
    let ordered = json!({"text": {"en": "Order 0.45, 0.5 and 0.405 from least to greatest."}, "given": null, "show_as": "decimal", "answer": "0.5, 0.45, 0.405", "check": "Ordered(sort([0.45, 0.5, 0.405]))"});
    let r = result(ordered);
    assert_eq!(r.errors, vec!["The pack states 0.5, 0.45, 0.405 but check gives 0.405, 0.45, 0.5.".to_string()]);
}

#[test]
fn a_trap_that_only_turns_a_list_whose_order_does_not_count_is_told_so() {
    let sum = json!({
        "text": {"en": "Two numbers add to {given.s} and differ by {given.d}. What are they?"},
        "given": {"s": 10, "d": 4},
        "answer": "7, 3",
        "check": "AnyOrder([(given.s + given.d) / 2, (given.s - given.d) / 2])"
    });
    let mut turned = sum.clone();
    turned["trap"] = json!("AnyOrder([(given.s - given.d) / 2, (given.s + given.d) / 2])");
    fails(turned, &["The trap gives the same list as the answer in another order, 3, 7", "a list whose order does not count", "return a plain list, [a, b]"]);
    // In decimals where the pack writes them.
    fails(
        json!({"text": {"en": "Order 0.45, 0.5 and 0.405 from least to greatest."}, "given": null, "show_as": "decimal", "answer": "0.405, 0.45, 0.5",
            "check": "AnyOrder(sort([0.45, 0.5, 0.405]))", "trap": "let up = sort([0.45, 0.5, 0.405])\nAnyOrder([up[2], up[1], up[0]])"}),
        &["in another order, 0.5, 0.45, 0.405, and"],
    );
    // A trap that gives the same list in the same order gives the right answer, and is told only that.
    let mut same = sum;
    same["trap"] = json!("AnyOrder([(given.s + given.d) / 2, (given.s - given.d) / 2])");
    fails(same, &["The trap gives the right answer"]);
}

#[test]
fn an_inequality_whose_sign_is_typed_is_told_a_way_that_turns_it() {
    let r = taken(json!({"text": {"en": "Solve -2x > 6."}, "given": null, "answer": "x > -3", "check": "join([\"x > \", 6 / -2], \"\")"}));
    assert!(
        r.doubts.iter().any(|d| d.contains("check types the sign of x > -3 itself") && d.contains("(-2 * P(\"x\")).where(\">\", 6) is x < -3")),
        "{:?}",
        r.doubts
    );
    // What the note says to write gives the inequality turned, both ways it names.
    passes(json!({"text": {"en": "Solve -2x > 6."}, "given": null, "answer": "x < -3", "show_as": "math", "check": "(-2 * P(\"x\")).where(\">\", 6)"}));
    passes(json!({"text": {"en": "Solve -2x - 6 > 0."}, "given": null, "answer": "(-\\infty, -3)", "show_as": "math", "check": "solve_ineq(-2, -6, \">\")"}));
}

#[test]
fn where_the_pack_states_decimals_a_note_and_a_trap_say_math_in_decimals() {
    let game = json!({"text": {"en": "It costs $10 plus $2.50 a game. Write the cost of x games."}, "show_as": "math", "given": {"rate": "2.50", "fee": 10}});
    let mut off = game.clone();
    off["answer"] = json!("2.5x + 1");
    off["check"] = json!("P(given.rate, given.fee)");
    fails(off.clone(), &["The pack states 2.5x + 1 but check gives 2.5x + 10."]);
    // Stated in fractions, it is said in fractions.
    off["answer"] = json!("\\frac{5}{2}x + 1");
    fails(off, &["but check gives \\frac{5}{2}x + 10."]);
    let mut line = game;
    line["answer"] = json!("y = 2.5x + 10");
    line["check"] = json!("Equation(\"y\", P(given.rate, given.fee))");
    line["trap"] = json!("Equation(\"y\", P(given.fee, given.rate))");
    let r = taken(line);
    assert_eq!(r.traps, vec![json!("y = 10x + 2.5")]);
    // A trap that gives the answer says it as the pack writes it.
    fails(
        json!({"text": {"en": "Order 0.45, 0.5 and 0.405 from least to greatest."}, "given": null, "show_as": "decimal", "answer": "0.405, 0.45, 0.5",
            "check": "Ordered(sort([0.45, 0.5, 0.405]))", "trap": "Ordered(sort([0.45, 0.5, 0.405 + 0]))"}),
        &["The trap gives the right answer, 0.405, 0.45, 0.5, so"],
    );
}

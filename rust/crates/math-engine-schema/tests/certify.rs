//! A proved check that fails is refused where it happens, and a check says which proved checkers it passed.
use math_engine_schema::{check_pack, Pack, PackCheckReport};

/// A pack written in TOML for the test, read as the engine reads every pack: as JSON.
fn check_toml(src: &str) -> PackCheckReport {
    let json: serde_json::Value = toml::from_str(src).expect("TOML");
    check_pack(&Pack::from_loaded_json(json).expect("a pack"))
}

const PACK: &str = r#"
checker = "dsl"
langs = ["en"]

[[problem]]
id = "sum"
answer = "5/4"
given = { a = 3, b = 7, parts = 8 }
check = "given.a / given.parts + given.b / given.parts"
text = { en = 'Find \(\frac{{given.a}}{{given.parts}} + \frac{{given.b}}{{given.parts}}\).' }

[[problem]]
id = "round"
answer = "70"
given = { n = 65, to = 10 }
check = "rounded(given.n, given.to)"
text = { en = "Round {given.n} to the nearest {given.to}." }

[[problem]]
id = "steps"
answer = "5/4"
given = { a = 3, b = 7, parts = 8 }
check = """
let count = given.a + given.b
count / given.parts
"""
text = { en = "There are {given.a} eighths and {given.b} more eighths. How much is that? ({given.parts} eighths make a whole.)" }

[[problem]]
id = "times"
answer = "42"
given = { rows = 6, each = 7 }
check = "given.rows * given.each"
text = { en = "A hall has {given.rows} rows of {given.each} chairs. How many chairs are there?" }

[[problem]]
id = "around"
answer = "12"
given = { sides = [3, 4, 5] }
check = "polygon_perimeter(given.sides)"
text = { en = "A triangle has sides of {given.sides} cm. How far is it around?" }
"#;

fn one<'a>(report: &'a PackCheckReport, id: &str) -> &'a math_engine_schema::ItemCheckResult {
    report.results.iter().find(|r| r.id == id).unwrap_or_else(|| panic!("no result for {id}"))
}

#[test]
fn a_check_names_the_proved_checkers_it_passed() {
    let report = check_toml(PACK);
    assert!(report.schema_errors.is_empty(), "{:?}", report.schema_errors);
    for id in ["sum", "round", "around", "steps", "times"] {
        assert!(one(&report, id).ok, "{id}: {:?}", one(&report, id).errors);
    }
    let passed = |id: &str| one(&report, id).certified.iter().map(String::as_str).collect::<Vec<_>>();
    // One expression of the numbers given runs on the proved evaluator, which names each operation it carried.
    assert_eq!(passed("sum"), ["check_same", "eval_subst", "eval_subst:add", "eval_subst:div"]);
    assert_eq!(passed("times"), ["check_same", "eval_subst", "eval_subst:mul"]);
    // Work in steps runs on the engine, whose every sum, product and quotient passes its own proved check.
    assert_eq!(passed("steps"), ["check_quotient", "check_sum"]);
    assert!(passed("around").contains(&"check_perimeter"), "{:?}", passed("around"));
    // A helper names the checks of the sums and products it works with inside, beside its own: what a check names
    // is what ran, and a reviewer says what the problem is about.
    assert!(passed("round").contains(&"check_round_half_away"), "{:?}", passed("round"));
    for id in ["sum", "times", "steps", "around"] {
        assert!(!passed(id).contains(&"check_round_half_away"), "{id}");
    }
    for id in ["sum", "times", "steps", "round"] {
        assert!(!passed(id).contains(&"check_perimeter"), "{id}");
    }
}

#[test]
fn reading_a_number_names_no_checker() {
    // A mixed number whose part passes a whole is read through the proved sum check, and a decimal through the
    // proved decimal check: reading them is not adding them.
    let report = check_toml(
        r#"
checker = "dsl"
langs = ["en"]

[[problem]]
id = "read"
answer = "4"
given = { a = "2 7/5", b = "0.5" }
check = "given.a * given.b * 4 - given.a + 3/5"
text = { en = "Work out 4 times {given.a} times {given.b}, take away {given.a} and add 3/5." }
"#,
    );
    let read = one(&report, "read");
    assert!(read.ok, "{:?}", read.errors);
    assert_eq!(read.certified, ["check_difference", "check_product", "check_quotient", "check_sum"]);
    let report = check_toml(
        r#"
checker = "dsl"
langs = ["en"]

[[problem]]
id = "read"
answer = "1.7"
given = { a = "2 7/5", b = "0.5" }
check = "given.a * given.b"
text = { en = "Find {given.b} of {given.a}." }
"#,
    );
    let read = one(&report, "read");
    assert!(read.ok, "{:?}", read.errors);
    assert_eq!(read.certified, ["check_product"]);
}

#[test]
fn a_proved_check_that_fails_refuses_its_problem_and_leaves_the_others() {
    math_engine_core::certify::fail_next();
    let report = check_toml(PACK);
    let refused: Vec<_> = report.results.iter().filter(|r| !r.ok).collect();
    assert_eq!(refused.len(), 1, "{:?}", report.results.iter().map(|r| (&r.id, &r.errors)).collect::<Vec<_>>());
    let first = refused[0];
    assert_eq!(first.id, "sum");
    assert!(first.errors.iter().any(|e| e.contains("could not be confirmed. An internal check failed")), "{:?}", first.errors);
    // Nothing the refused work came to is reported, and the page gets an answer to print.
    assert!(first.computed.is_none() && first.worked.is_none() && first.certified.is_empty());
    assert!(!report.ok);
    for id in ["round", "steps", "times", "around"] {
        assert!(one(&report, id).ok, "{id}");
    }
    // The next run is whole again.
    assert!(check_toml(PACK).results.iter().all(|r| r.ok));
}

/// The names a piece of work passes, run the way a check runs.
fn passes<T>(work: impl FnOnce() -> T) -> Vec<String> {
    math_engine_core::certify::scope(work).expect("no proved check fails").1
}

fn names(found: &[String], name: &str) -> bool {
    found.iter().any(|n| n == name)
}

// Where a proved check reaches only so far, the value past its reach is still worked out and no proved checker is
// named for it: so no benchmark can bind the capability through a problem out there.
#[test]
fn a_power_names_the_proved_check_up_to_an_exponent_of_32() {
    use math_engine_core::Rational;
    let two = Rational::from_i64(2);
    for exp in [1, 5, 32, -32] {
        assert!(names(&passes(|| two.pow_i32(exp).unwrap()), "check_int_pow"), "2^{exp}");
    }
    for exp in [33, -33, 64] {
        let found = passes(|| two.pow_i32(exp).unwrap());
        assert!(!names(&found, "check_int_pow"), "2^{exp}: {found:?}");
    }
    assert_eq!(two.pow_i32(33).unwrap().to_string(), "8589934592");
    // Florida's largest exponent before grade 8 is 5, and every base passes the check there: 0, 1 and -1 too.
    for base in [0, 1, -1, -2, 7] {
        let found = passes(|| math_engine_dsl::run(&format!("({base}) ^ 5"), None, None).unwrap());
        assert!(names(&found, "check_int_pow"), "({base})^5: {found:?}");
    }
    // Past 32 the sign of 0, 1 and -1 is read off, with no proved check.
    let found = passes(|| math_engine_dsl::run("(-1) ^ 1001", None, None).unwrap());
    assert!(!names(&found, "check_int_pow"), "{found:?}");
}

#[test]
fn scientific_notation_names_the_proved_check_up_to_a_power_of_64() {
    use math_engine_core::Rational;
    let ten = Rational::from_i64(10);
    let at = |power: i32| (Rational::from_i64(32) * ten.pow_i32(power).unwrap()).checked_div(&ten).unwrap();
    for power in [0, 5, -7, 64, -64] {
        let found = passes(|| at(power).format_scientific(false).unwrap());
        assert!(names(&found, "check_scientific"), "3.2e{power}: {found:?}");
    }
    for power in [65, -65] {
        let mut found = Vec::new();
        let written = math_engine_core::certify::scope(|| at(power).format_scientific(false).unwrap()).map(|(text, names)| {
            found = names;
            text
        });
        assert!(written.is_ok() && !names(&found, "check_scientific"), "3.2e{power}: {found:?}");
    }
}

#[test]
fn a_determinant_names_the_proved_check_for_two_rows_only() {
    use math_engine_core::{Matrix, Rational};
    let q = Rational::from_i64;
    let two = Matrix::new(vec![vec![q(1), q(2)], vec![q(3), q(4)]]).unwrap();
    let found = passes(|| two.det().unwrap());
    assert!(names(&found, "check_mat2_det"), "{found:?}");
    let three = Matrix::new(vec![vec![q(2), q(0), q(1)], vec![q(1), q(3), q(2)], vec![q(1), q(1), q(1)]]).unwrap();
    let found = passes(|| three.det().unwrap());
    assert!(!names(&found, "check_mat2_det"), "{found:?}");
    assert_eq!(three.det().unwrap(), q(0));
}

#[test]
fn a_vector_names_the_proved_check_in_the_plane_only() {
    let plane = passes(|| math_engine_dsl::run("Vector(1, 2) + Vector(3, 4)", None, None).unwrap());
    assert!(names(&plane, "check_vec2_op"), "{plane:?}");
    let space = passes(|| math_engine_dsl::run("Vector(1, 2, 3) + Vector(3, 4, 5)", None, None).unwrap());
    assert!(!names(&space, "check_vec2_op"), "{space:?}");
}

// A surface that once came back with no proved check: each now passes one.
#[test]
fn the_arithmetic_a_check_writes_passes_a_proved_check() {
    for (source, name) in [
        ("given.a - given.b - 1", "check_difference"),
        ("let n = given.a\n-n", "check_difference"),
        ("floor(given.a / given.b)", "check_order"),
        ("ceil(given.a / given.b)", "check_order"),
        ("mod(given.a, given.b)", "check_div_rem"),
        ("sqrt(given.a * given.a)", "check_product"),
    ] {
        let given = serde_json::json!({"a": "17", "b": "5"});
        let found = passes(|| math_engine_dsl::run(source, None, Some(&given)).unwrap());
        assert!(names(&found, name), "{source}: {found:?}");
    }
}

// Rewriting a fraction, when the rewriting is the work a problem asks for, passes the proved check of the form it
// writes: a new bottom or lowest terms the equivalence check, the wholes taken out or put back the mixed-number
// check, decimal notation the decimal check, and whether two fractions name the same amount the equivalence check.
#[test]
fn rewriting_a_fraction_names_the_proved_check_of_its_form() {
    for (source, name, shown) in [
        ("Fraction(7, 10).over(100)", "check_equiv", "70/100"),
        ("Fraction(9, 12).simplest()", "check_equiv", "3/4"),
        ("Fraction(17, 5).mixed()", "check_mixed_number", "3 2/5"),
        ("Fraction(-17, 5).mixed()", "check_mixed_number", "-3 2/5"),
        ("Mixed(2, 3, 4).improper()", "check_mixed_number", "11/4"),
        ("Mixed(2, 3, 10).over(100).mixed()", "check_mixed_number", "2 30/100"),
        ("Fraction(7, 100).decimal()", "check_decimal_rep", "7/100"),
        ("Mixed(3, 5, 10).decimal()", "check_decimal_rep", "7/2"),
        ("Fraction(3, 8).decimal()", "check_decimal_rep", "3/8"),
        ("Fraction(2, 4).equivalent(Fraction(3, 6))", "check_equiv", "true"),
        ("Fraction(2, 4).equivalent(Fraction(2, 6))", "check_equiv", "false"),
    ] {
        let mut value = None;
        let found = passes(|| value = Some(math_engine_dsl::run(source, None, None).unwrap().value));
        assert!(names(&found, name), "{source}: {found:?}");
        assert_eq!(value.unwrap().to_string(), shown, "{source}");
    }
    // A mixed number with more than a whole on top is held to the proved sum of its parts instead.
    let found = passes(|| math_engine_dsl::run("Mixed(3, 7, 5).improper()", None, None).unwrap());
    assert!(names(&found, "check_sum") && !names(&found, "check_mixed_number"), "{found:?}");
    // A rewriting that leaves the writing as it was names nothing: writing a fraction down, putting back wholes it
    // never had, a bottom it already has, lowest terms it is already in, or wholes a fraction below one does not have.
    for source in [
        "Fraction(7, 10)",
        "Fraction(7, 10).improper()",
        "Mixed(0, 3, 4).improper()",
        "Fraction(7, 100).over(100)",
        "Fraction(\"0.07\").over(100)",
        "Fraction(3, 4).simplest()",
        "Fraction(3, 4).mixed()",
        "Mixed(2, 3, 4).mixed()",
    ] {
        let found = passes(|| math_engine_dsl::run(source, None, None).unwrap());
        assert!(!["check_equiv", "check_mixed_number", "check_decimal_rep"].iter().any(|n| names(&found, n)), "{source}: {found:?}");
    }
    // A third has no decimal that ends, so it has no decimal notation to check.
    assert!(math_engine_dsl::run("Fraction(1, 3).decimal()", None, None).is_err());
}

#[test]
fn a_fraction_in_words_names_the_proved_word_form_check() {
    // Writing a fraction in words, and reading one, each pass the proved word-form check.
    for (source, gives) in [
        ("Fraction(4, 3).words()", "four-thirds"),
        ("Fraction(4, 3).words(\"numeral\")", "4 thirds"),
        ("Fraction(1, 2).words()", "one-half"),
        ("Fraction(\"four-eighths\")", "4/8"),
        ("Fraction(\"1 twelfth\")", "1/12"),
    ] {
        let mut value = None;
        let found = passes(|| value = Some(math_engine_dsl::run(source, None, None).unwrap().value));
        assert!(names(&found, "check_fraction_words"), "{source}: {found:?}");
        assert_eq!(value.unwrap().to_string(), gives, "{source}");
    }
    // A fraction written with numbers reads nothing in words.
    let found = passes(|| math_engine_dsl::run("Fraction(\"4/3\")", None, None).unwrap());
    assert!(!names(&found, "check_fraction_words"), "{found:?}");
    // Outside Florida's tops and bottoms, and words that are not its form, are refused.
    for source in ["Fraction(21, 4).words()", "Fraction(-4, 3).words()", "Fraction(\"one-thirds\")", "Fraction(\"four thirds\")"] {
        assert!(math_engine_dsl::run(source, None, None).is_err(), "{source}");
    }
}

#[test]
fn proof_linear_combinations_record_check_dot_eq() {
    use math_engine_core::{verify_algebraic_proof, ProofStep};
    use math_engine_schema::proof::proof_check;
    use serde_json::json;

    // Direct core proof verifier records check_dot_eq.
    let core_steps = vec![
        ProofStep { statement: "2x + 3 = 11".into(), reason: "Given".into() },
        ProofStep { statement: "2x = 8".into(), reason: "Subtraction Property of Equality".into() },
        ProofStep { statement: "x = 4".into(), reason: "Division Property of Equality".into() },
    ];
    let (core_rep, core_cert) =
        math_engine_core::certify::scope(|| verify_algebraic_proof(&core_steps, 'x'))
            .expect("valid core proof should not refuse scope");
    assert!(core_rep.ok, "{core_rep:?}");
    assert!(names(&core_cert, "check_dot_eq"), "{core_cert:?}");

    // Schema proof_check records check_dot_eq on valid linear-combination steps.
    let schema_proof = json!([
        ["2x + 3y = 10", "Given"],
        ["x - y = 0", "Given"],
        ["x = 2", "Algebra"],
        ["y = 2", "Algebra"]
    ]);
    let ((notes, doubts), schema_cert) =
        math_engine_core::certify::scope(|| proof_check(&schema_proof, Some(&json!("y = 2"))))
            .expect("valid schema proof should not refuse scope");
    assert!(notes.is_empty() && doubts.is_empty(), "{notes:?} {doubts:?}");
    assert!(names(&schema_cert, "check_dot_eq"), "{schema_cert:?}");

    // Invalid steps are rejected cleanly without panicking or refusing scope.
    let bad_proof = json!([
        ["2x + 3 = 11", "Given"],
        ["2x = 14", "Subtraction Property of Equality"]
    ]);
    let ((bad_notes, _), _) =
        math_engine_core::certify::scope(|| proof_check(&bad_proof, None))
            .expect("invalid proof should fail cleanly without refusing scope");
    assert!(!bad_notes.is_empty(), "expected rejection for invalid proof");

    // End-to-end check_pack on a proof problem executes check_dot_eq.
    // verify.rs:1485 wraps each problem (including prob.proof) in certify::scope so a failed
    // check_dot_eq refuses the problem, while ItemCheckResult.certified is populated only by check_item.
    let (report, pack_cert) = math_engine_core::certify::scope(|| {
        check_toml(
            r#"
langs = ["en"]

[[problem]]
id = "alg_proof"
text = { en = "Solve and justify each step." }
prove = "x = 4"
proof = [
    ["2x + 3 = 11", "Given"],
    ["2x = 8", "Subtraction Property of Equality"],
    ["x = 4", "Division Property of Equality"],
]
"#,
        )
    })
    .expect("valid proof pack should not refuse scope");
    let item = one(&report, "alg_proof");
    assert!(item.ok, "{:?}", item.errors);
    assert!(names(&pack_cert, "check_dot_eq"), "{pack_cert:?}");
}

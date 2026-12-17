//! What the engine works out, and what it refuses, for every case the sweeps of 2026-12-11 found it getting wrong,
//! hanging on or refusing for no reason. Each case is a check's whole program, and each must keep giving this answer.

use std::time::{Duration, Instant};

use math_engine_dsl::run;
use math_engine_core::{Rational, ShowAs, Value};

fn value(src: &str) -> Value {
    match run(src, None, None) {
        Ok(out) => out.value,
        Err(e) => panic!("{src:?} was refused: {e}"),
    }
}

fn shown(src: &str) -> String {
    value(src).format_as(None).unwrap_or_else(|e| panic!("{src:?} would not print: {e}"))
}

fn refused(src: &str, because: &str) {
    let started = Instant::now();
    match run(src, None, None) {
        Ok(out) => panic!("{src:?} gave {} where it should be refused", out.value),
        Err(e) => {
            let msg = e.to_string();
            assert!(msg.contains(because), "{src:?} was refused with {msg:?}, not for {because:?}");
        }
    }
    assert!(started.elapsed() < Duration::from_secs(5), "{src:?} took {:?} to refuse", started.elapsed());
}

#[test]
fn juxtaposition_is_refused_not_read_as_two_statements() {
    refused("2(3 + 4)", "side by side");
    refused("2 PI", "side by side");
    assert_eq!(shown("2 * (3 + 4)"), "14");
    // A line may go on inside brackets and after an operator.
    assert_eq!(shown("(1 +\n 2) *\n 3"), "9");
}

#[test]
fn a_statement_that_does_nothing_is_refused() {
    refused("let x = 5\nx + 1\nx", "does nothing");
}

#[test]
fn equality_is_by_value() {
    assert_eq!(shown("set(1, 2) == set(2, 1)"), "true");
    assert_eq!(shown("sqrt(8) == 2 * sqrt(2)"), "true");
    assert_eq!(shown("1 == 1.0"), "true");
    assert_eq!(shown("1 == Complex(1, 0)"), "true");
    assert_eq!(shown("[1, 2] == [2, 1]"), "false");
    assert_eq!(shown("qty(12, \"in\") == qty(1, \"ft\")"), "true");
    refused("1 == \"1\"", "cannot compare");
}

#[test]
fn sets_hold_each_value_once_and_print_in_order() {
    assert_eq!(shown("set(1, 1, 2)"), "1, 2");
    assert_eq!(shown("set(10, 9, 100)"), "9, 10, 100");
    assert_eq!(shown("len(set(2, 2, 4/2))"), "1");
}

#[test]
fn and_or_stop_once_the_left_side_decides() {
    assert_eq!(shown("false && (1 / 0 == 1)"), "false");
    assert_eq!(shown("true || (1 / 0 == 1)"), "true");
    refused("1 && true", "true or false");
}

#[test]
fn units_convert_and_refuse_what_measures_something_else() {
    assert_eq!(shown("qty(3, \"ft\") + qty(6, \"in\")"), "7/2 ft");
    assert_eq!(shown("qty(60, \"mi\") / qty(2, \"hr\")"), "30 mi/hr");
    assert_eq!(shown("qty(1, \"hr\") ^ 0"), "1");
    assert_eq!(shown("qty(4, \"\")"), "4");
    assert_eq!(shown("qty(3, \"ft\") - qty(6, \"in\")"), "5/2 ft");
    refused("qty(4, \"ft\") * qty(3, \"ft\") + qty(1, \"ft\") ^ 3", "'sq ft' and 'cu ft'");
    assert_eq!(shown("qty(5, \"ft\") < qty(61, \"in\")"), "true");
    assert_eq!(shown("100 / qty(4, \"hr\")"), "25 1/hr");
    assert_eq!(shown("qty(3, \"$\") * 4"), "$12.00");
    assert!(run("qty(5, \"ft\") + qty(2, \"lb\")", None, None).is_err());
    assert!(run("qty(2, \"ft\") ^ 127", None, None).is_err());

    // An answer in another unit of the same kind is turned into it; one of another kind is refused.
    let speed = value("qty(60, \"mi\") / qty(1, \"hr\")");
    assert!(speed.matches_answer("88", None, Some("ft/s")).unwrap());
    assert!(speed.matches_answer("60", None, Some("mph")).unwrap());
    let area = value("qty(1, \"ft\") * qty(1, \"ft\")");
    assert!(area.matches_answer("144", None, Some("sq in")).unwrap());
    assert!(area.matches_answer("144", None, Some("cu in")).is_err());
    // unit() puts an amount already in a unit into another one.
    assert_eq!(shown("unit(qty(3, \"ft\"), \"in\")"), "36 in");
    assert_eq!(shown("unit(qty(2, \"ft\") * qty(3, \"ft\"), \"sq in\")"), "864 sq in");
    refused("unit(qty(3, \"ft\"), \"lb\")", "lb");
}

#[test]
fn rounding_floor_and_ceiling_work_on_roots_and_pi() {
    assert_eq!(shown("round(PI * 25, 1)"), "157/2");
    assert_eq!(shown("round(sqrt(2), 3)"), "707/500");
    assert_eq!(shown("round(1250, -2)"), "1300");
    assert_eq!(shown("round(-2.5)"), "-3");
    assert_eq!(shown("floor(sqrt(50))"), "7");
    assert_eq!(shown("ceil(PI)"), "4");
    assert_eq!(shown("PI < sqrt(10)"), "true");
    assert_eq!(shown("abs(1 - sqrt(2)) == sqrt(2) - 1"), "true");
    assert_eq!(shown("max(sqrt(2), 3/2)"), "3/2");
}

#[test]
fn min_max_range_take_the_forms_the_page_engine_takes() {
    assert_eq!(shown("max([3, 9, 2])"), "9");
    assert_eq!(shown("min(3, 9, 2)"), "2");
    assert_eq!(value("range(5)"), value("[0, 1, 2, 3, 4]"));
    assert_eq!(value("range(1, 4)"), value("[1, 2, 3]"));
    assert_eq!(value("range(10, 0, -3)"), value("[10, 7, 4, 1]"));
    assert_eq!(
        value("range(9223372036854775806, 9223372036854775807)"),
        value("[9223372036854775806]")
    );
    refused("range(0, 5, 0)", "never ends");
}

#[test]
fn fractional_powers_and_roots() {
    assert_eq!(shown("4 ^ (1/2)"), "2");
    assert_eq!(shown("8 ^ (2/3)"), "4");
    assert_eq!(shown("2 ^ (1/2) == sqrt(2)"), "true");
    assert_eq!(shown("root(27, 3)"), "3");
    assert_eq!(shown("root(2, 3) ^ 3"), "2");
    assert!(run("(-4) ^ (1/2)", None, None).is_err());
}

#[test]
fn factoring_and_primes_past_i64() {
    assert_eq!(value("primes(18446744073709551557)"), value("[18446744073709551557]"));
    assert_eq!(value("primes(1000000016000000063)"), value("[1000000007, 1000000009]"));
    assert_eq!(shown("is_prime(18446744073709551557)"), "true");
}

#[test]
fn mode_follows_the_page_engine() {
    assert_eq!(value("mode([1, 2, 3])"), Value::List(vec![]));
    assert_eq!(value("mode([7])"), value("[7]"));
    assert_eq!(value("mode([1, 1, 2, 2, 3])"), value("[1, 2]"));
}

#[test]
fn growth_is_refused_quickly_instead_of_hanging() {
    refused("prod(range(1, 10000))", "digits");
    refused("2 ^ 100000", "digits");
    refused("sqrt(2) ^ 100000", "digits");
    refused("(sqrt(2) + sqrt(3)) ^ 10000", "digits");
    refused("P(1, 1) ^ 300", "degree");
    assert_eq!(shown("1 ^ 1000000"), "1");
    assert_eq!(shown("(-1) ^ 1000001"), "-1");
    // 3^20000 has 9,543 digits: under the limit, so it is worked out.
    assert!(run("3 ^ 20000", None, None).is_ok());
}

/// Debug builds use stack frames many times the size of release ones, so the deep cases run on a stack big enough
/// for debug frames; `tools/build_wasm.py` checks the same inputs against the wasm module's own stack.
fn on_big_stack(f: impl FnOnce() + Send + 'static) {
    std::thread::Builder::new()
        .stack_size(64 << 20)
        .spawn(f)
        .unwrap()
        .join()
        .unwrap_or_else(|e| std::panic::resume_unwind(e));
}

#[test]
fn deep_nesting_is_refused_instead_of_overflowing() {
    on_big_stack(|| {
        let parens = format!("{}1{}", "(".repeat(2000), ")".repeat(2000));
        refused(&parens, "levels");
        refused(&vec!["1"; 3000].join(" + "), "levels");
        refused(&format!("2{}", "^2".repeat(500)), "levels");
        refused(&format!("{}1", "-".repeat(500)), "levels");
        refused(&format!("{}-1{}", "abs(".repeat(97), ")".repeat(97)), "levels");
        assert_eq!(shown(&vec!["1"; 90].join(" + ")), "90");
        assert_eq!(shown(&format!("{}1", "-".repeat(98))), "1");
        assert_eq!(shown(&format!("{}1{}", "abs(".repeat(45), ")".repeat(45))), "1");
    });
}

#[test]
fn keep_gives_one_name_one_value() {
    refused("let x = keep(\"a\", 5)\nlet y = keep(\"a\", 3)\nx + y", "two values");
    assert_eq!(shown("let x = keep(\"a\", 5)\nlet y = keep(\"a\", 5)\nx + y"), "10");
    refused("keep(\"1a\", 5)", "name");
}

#[test]
fn names_that_already_mean_something_cannot_be_given_a_value() {
    refused("let PI = 3\nPI", "already means");
    refused("let sqrt = 3\nsqrt", "already means");
    refused("let x = 1\nlet x = 2\nx", "second value");
    let fig = serde_json::json!({"x": 1});
    assert!(run("let figure = 62\nfigure", Some(&fig), None).is_err());
}

#[test]
fn strings_keep_their_letters() {
    assert_eq!(value("\"café — ½\""), Value::Text("café — ½".into()));
}

#[test]
fn numbers_print_the_way_the_answer_asks() {
    let third = Value::Rational(Rational::from_ratio(1, 3).unwrap());
    assert_eq!(third.format_as(Some(ShowAs::Percent)).unwrap(), "33 1/3%");
    assert_eq!(third.format_as(Some(ShowAs::Repeating)).unwrap(), "0.3\u{305}");
    assert_eq!(third.format_latex(Some(ShowAs::Repeating)).unwrap(), "0.\\overline{3}");
    let big = Value::Rational(Rational::from_i64(160_000_000));
    assert_eq!(big.format_as(Some(ShowAs::Scientific)).unwrap(), "1.6 × 10^8");
}

#[test]
fn stated_numbers_are_read_the_way_people_write_them() {
    let p = |s: &str| Rational::parse(s);
    assert_eq!(p("1,500").unwrap(), Rational::from_i64(1500));
    assert!(p("1,5").is_err(), "a decimal comma is read only where the language uses one");
    assert_eq!(p("2 1/2").unwrap(), Rational::from_ratio(5, 2).unwrap());
    assert_eq!(p("½").unwrap(), Rational::from_ratio(1, 2).unwrap());
    assert_eq!(p("−3").unwrap(), Rational::from_i64(-3));
    assert_eq!(p("$1,250.50").unwrap(), Rational::from_ratio(250_100, 200).unwrap());
    assert_eq!(p("1.6 × 10^8").unwrap(), Rational::from_i64(160_000_000));
    assert_eq!(p("0.\\overline{3}").unwrap(), Rational::from_ratio(1, 3).unwrap());
    assert_eq!(p(".75").unwrap(), Rational::from_ratio(3, 4).unwrap());
}

#[test]
fn text_answers_compare_the_way_the_page_does() {
    let t = |s: &str| Value::Text(s.into());
    assert!(t("odd").matches_answer("Odd", Some(ShowAs::Text), None).unwrap());
    assert!(t("300 + 20 + 5").matches_answer("300+20+5", Some(ShowAs::Text), None).unwrap());
    assert!(!t("mL").matches_answer("ML", Some(ShowAs::Text), None).unwrap());
    assert!(!t("A").matches_answer("a", Some(ShowAs::Text), None).unwrap());
}

#[test]
fn complex_numbers_read_mixed_numbers_and_either_order() {
    use math_engine_core::Complex;
    assert_eq!(Complex::parse("2 1/2 + i").unwrap(), Complex::parse("5/2 + i").unwrap());
    assert_eq!(Complex::parse("2i + 5").unwrap(), Complex::parse("5 + 2i").unwrap());
    assert_eq!(Complex::parse("1 + (3/4)i").unwrap(), Complex::parse("1 + 3/4i").unwrap());
}

#[test]
fn trig_names_the_angle_it_cannot_give_exactly() {
    refused("cos(37)", "37");
    assert_eq!(value("cos(36)"), value("(1 + sqrt(5)) / 4"));
    assert_eq!(value("cos(60)"), value("1/2"));
}

#[test]
fn polynomials_read_as_the_page_engine_reads_them() {
    // P lists its coefficients from the highest power down, as web/core.js does.
    assert_eq!(shown("P(1, 5, 6)"), "x^2 + 5x + 6");
    assert_eq!(shown("P(2, -1)"), "2x - 1");
    // An expression a given holds is read as the problem prints it.
    assert_eq!(shown("P(\"3(2x - 4) + 5x\")"), "11x - 12");
    assert_eq!(shown("P(\"(t + 2)(t + 3)\")"), "t^2 + 5t + 6");
    assert_eq!(shown("P(\"x + 2\") * P(\"x + 3\")"), "x^2 + 5x + 6");
    assert_eq!(shown("P(\"x + y\")"), "x + y");
    refused("P(\"x^100000\")", "small integer");
    // The answer is matched however its room and its powers are written, and only in the same form.
    let p = value("P(1, 5, 6)");
    for stated in ["6 + 5x + x^2", "x^2 + 5x + 6", "x^2+5x+6", "x² + 5x + 6", "\\(x^{2} + 5x + 6\\)"] {
        assert!(p.matches_answer(stated, Some(ShowAs::Math), None).unwrap(), "{stated}");
    }
    for stated in ["(x + 2)(x + 3)", "x^2 + 5x + 7", "6 + 5X + x^2", "x² + x + 4x + 6"] {
        assert!(!p.matches_answer(stated, Some(ShowAs::Math), None).unwrap_or(false), "{stated}");
    }
}

#[test]
fn a_unit_on_one_side_is_read_unless_the_sides_are_a_conversion_apart() {
    use math_engine_dsl::typed_wrong;
    assert_eq!(typed_wrong("\\(2 \\times (5 \\times 3) = 31\\text{ sq ft}\\)", None).len(), 1);
    assert_eq!(typed_wrong("\\(3 + 4 = 8\\text{ apples}\\)", None).len(), 1);
    for line in ["\\(60 + 60 = 2\\text{ hours}\\)", "\\(12 \\times 12 = 1\\text{ sq ft}\\)", "\\(2 \\times 15 = 30\\text{ sq ft}\\)", "\\(6 + 6 = 1\\text{ dozen}\\)"] {
        assert!(typed_wrong(line, None).is_empty(), "{line}: {:?}", typed_wrong(line, None));
    }
}

#[test]
fn a_check_written_as_javascript_is_told_what_this_language_writes_instead() {
    // What a pack moved from the JavaScript engine leaves behind, each said by name and not as two things side by side.
    refused("return given.rows * given.each;", "has no return");
    refused("var n = 4 * 6; n + 1", "named with let");
    refused("const n = 4 * 6\nn + 1", "named with let");
    refused("let t = 0\nfor (let k = 1; k <= 4; k++) { t += k }\nt", "no loop");
    // A check with several of them is told each, the loop first: it is the most to change.
    refused("var t = 0; for (var k = 1; k <= 4; k++) { t += k; } return t;", "no loop, no function of your own and no value that changes");
    refused("var t = 0; for (var k = 1; k <= 4; k++) { t += k; } return t;", "JavaScript; a check has no return");
    refused("var t = 0; for (var k = 1; k <= 4; k++) { t += k; } return t;", "the answer, and each line before it is let name = value; a value is named with let");
    refused("return range(1, 41).filter(function (n) { return n % 8 === 0; }).length;", "range(a, b, step)");
    refused("17 % 5", "mod(a, b)");
    refused("if 3 === 3 { 1 } else { 2 }", "equal is ==");
    refused("3 > 2 ? 3 : 2", "if a > b { a } else { b }");
    refused("greatest({ Rosa: 5, Theo: 7 })", "record(\"Rosa\", 5, \"Theo\", 7)");
    refused("Math.pow(2, 10)", "Math is JavaScript's");
    refused("Math.floor(7 / 2)", "Math is JavaScript's");
    refused("2 * Math.PI", "Math is JavaScript's");
    // A check that reads is left alone, whatever its values are called, and so is one with those words in its text.
    assert_eq!(shown("let var = 3\nvar + 1"), "4");
    assert_eq!(shown("if 2 > 1 { \"return\" } else { \"for\" }"), "return");
    // A formula broken before its operator says so, whichever the operator.
    refused("10\n+ 4", "+ has nothing in front of it");
    refused("10\n* 4", "end the line with its operator, as 10 *");
    refused("10\n- 4", "works something out and does nothing with it");
    assert_eq!(shown("10 +\n4"), "14");
    refused("3 = 3", "two values are compared with ==");
    refused("2 * (3 + )", "a bracket ) stands where a value is expected");
    refused("2 *", "stops where a value is expected");
    // One that does not read and has nothing of JavaScript in it keeps the message it had.
    refused("2 (3 + 4) # 50% off", "side by side");
    refused("keep(\"té\" 3) // return", "expected");
}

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

/// A number before a root of a fraction is their product: 5√(2/π) is the radius of a pool of 50 m², as the engine
/// writes it, (5√2)/√π. A fraction after a number is still a mixed number, and a root of another number is not it.
#[test]
fn a_number_before_a_root_of_a_fraction_is_read_as_their_product() {
    let radius = math_engine_dsl::run("root(F(50).div(PI))", None, None).unwrap().value;
    for (stated, right) in [
        (r"5\sqrt{\frac{2}{\pi}}", true),
        (r"\frac{5\sqrt{2}}{\sqrt{\pi}}", true),
        (r"\frac{5\sqrt{2\pi}}{\pi}", true),
        (r"\sqrt{\frac{2}{\pi}}", false),
        (r"5\sqrt{\frac{3}{\pi}}", false),
    ] {
        assert_eq!(radius.matches_answer(stated, Some(math_engine_core::ShowAs::Math), None).unwrap(), right, "{stated}");
    }
    let mixed = math_engine_dsl::run("F(7, 3)", None, None).unwrap().value;
    assert!(mixed.matches_answer("2 1/3", None, None).unwrap());
}

/// A quantity's answer may write its unit after its number, where the problem gives none to read it in: 12 square cm
/// and 12 cm² are the area of 3 cm by 4 cm, 1 1/2 cups is a mixed number of cups, and 12 cm is no area.
#[test]
fn a_unit_written_after_the_number_is_read() {
    let area = value(r#"qty(3, "cm") * qty(4, "cm")"#);
    for stated in ["12 square cm", "12 sq cm", "12 cm²", "12 square centimeters"] {
        assert!(area.matches_answer(stated, None, None).unwrap(), "{stated}");
    }
    assert!(!area.matches_answer("13 square cm", None, None).unwrap());
    assert!(area.matches_answer("12 cm", None, None).is_err());
    assert!(value(r#"qty(F(3, 2), "cup")"#).matches_answer("1 1/2 cups", None, None).unwrap());
}

/// How values are written for the key. A number before a letter or a bracket stands beside it, 3(x + 2)^2 and 6n, and a
/// product of numbers keeps its sign; a rule in pieces says where each piece holds as an inequality; arithmetic written
/// out with numbers alone is not math; a list of angles is LaTeX item by item.
#[test]
fn values_are_written_as_the_key_prints_them() {
    let tex = |src: &str| value(src).format_latex(None).unwrap();
    assert_eq!(shown(r#"Sum(Product(3, Power(Sum("x", 2), 2)), 7)"#), "3(x + 2)^{2} + 7");
    assert_eq!(shown(r#"Product(6, "n")"#), "6n");
    assert_eq!(shown("Product(2, Sum(8, 7))"), "2 × (8 + 7)");
    let rule = r#"Piecewise([P("2 - x"), P("x").where("<=", 0)], [P("x^2 - 1"), P("x").where(">", 0)])"#;
    assert_eq!(shown(rule), "-x + 2 if x ≤ 0; x^2 - 1 if x > 0");
    assert_eq!(tex(rule), r"\begin{cases}-x + 2 & x \le 0 \\ x^{2} - 1 & x > 0\end{cases}");
    assert_eq!(tex(r#"P("x").where("<", -1).or(P("x").where(">", 3))"#), r"(-\infty, -1) \cup (3, \infty)");
    assert!(!value("expanded(325)").is_math());
    assert!(value(r#"Sum(300, "n")"#).is_math());
    assert_eq!(tex("[PI / 6, PI / 3]"), r"\frac{\pi}{6}, \frac{\pi}{3}");
}

/// A vertex past the engine says why: one with π or a root beside a letter, and one of something not a quadratic.
#[test]
fn a_vertex_says_what_it_takes() {
    refused(r#"(PI * P("r") ^ 2 - 50).vertex()"#, r"Cannot find the vertex of \pi r^2 - 50 here");
    refused(r#"(P("x") * P("y")).vertex()"#, "A vertex requires a quadratic.");
}

/// A Greek letter spelled out in P reads as a product of letters, so it is refused with the way to write it.
#[test]
fn a_greek_letter_spelled_out_is_refused_with_its_spelling() {
    refused(r#"P("2theta + 1")"#, r#"P("\\theta")"#);
    assert_eq!(shown(r#"P("2\\theta + 1")"#), shown(r#"P("2θ + 1")"#));
    assert_eq!(shown(r#"P("ab + 1")"#), "ab + 1");
}

/// In a string a backslash comes only before another backslash or a quote. Any other is refused, not read: "\theta"
/// once gave a tab and the letters h, e, t and a, and "\pi" stood only because p is not an escape. The refusal says
/// how to write the command, and gives the letter itself where it is one.
#[test]
fn a_backslash_before_anything_but_a_backslash_or_a_quote_is_refused() {
    refused(r#"P("\theta")"#, r#"\theta in a string"#);
    refused(r#"P("\theta")"#, r#"takes two, "\\theta", or the letter itself, "θ""#);
    refused(r#"P("2\tau + 1")"#, r#"takes two, "\\tau", or the letter itself, "τ""#);
    refused(r#"P("\nu")"#, r#"\nu in a string"#);
    refused(r#"P("\pi * r")"#, r#"takes two, "\\pi""#);
    refused(r#"P("x \cdot y")"#, r#"\cdot in a string"#);
    refused(r#"join(["a", "b"], "\n")"#, r#"\n in a string"#);
    refused(r#"len("a\1")"#, r#"\1 in a string"#);
    refused(r#"len("a\é")"#, r#"\é in a string"#);
    // What a backslash escapes is read: itself and each quote.
    assert_eq!(shown(r#"P("\\theta")"#), shown(r#"P("θ")"#));
    assert_eq!(shown(r#"len("a\\b")"#), "3");
    assert_eq!(shown(r#"len("say \"yes\"")"#), "9");
    assert_eq!(shown(r#"len('it\'s')"#), "4");
}

/// An answer that writes one letter twice in a product is not finished: x^{1/3}x^{5/3} restates the question whose
/// answer is x^2. A root beside the letter is written as it is, x√x.
#[test]
fn a_letter_twice_in_a_product_is_not_finished() {
    let square = value(r#"P("x") ^ F(1, 3) * P("x") ^ F(5, 3)"#);
    assert!(square.matches_answer("x^2", Some(math_engine_core::ShowAs::Math), None).unwrap());
    assert!(!square.matches_answer("x^{1/3}x^{5/3}", Some(math_engine_core::ShowAs::Math), None).unwrap());
    assert!(!square.matches_answer("x \\cdot x", Some(math_engine_core::ShowAs::Math), None).unwrap());
    let half = value(r#"P("x") ^ F(3, 2)"#);
    assert!(half.matches_answer("x\\sqrt{x}", Some(math_engine_core::ShowAs::Math), None).unwrap());
}

/// A rule in pieces may be written with words: a comma after a rule, "if" before its condition, and "otherwise" for
/// the piece that holds where no other does.
#[test]
fn a_rule_in_pieces_is_read_with_its_words() {
    let rule = value(r#"Piecewise([P("2 - x"), P("x").where("<=", 0)], [P("x^2 - 1"), P("x").where(">", 0)])"#);
    let math = Some(math_engine_core::ShowAs::Math);
    for stated in [
        r"\begin{cases} 2 - x & x \le 0 \\ x^2 - 1 & x > 0 \end{cases}",
        r"\begin{cases} x^2 - 1, & \text{if } x > 0 \\ 2 - x, & \text{otherwise} \end{cases}",
    ] {
        assert!(rule.matches_answer(stated, math, None).unwrap(), "{stated}");
    }
    let wrong = r"\begin{cases} x^2 - 1, & \text{if } x > 0 \\ x - 2, & \text{otherwise} \end{cases}";
    assert!(!rule.matches_answer(wrong, math, None).unwrap());
}

/// An area out to no end has a value where it closes, and says it diverges where it grows without end.
#[test]
fn an_area_out_to_no_end_has_a_value_or_diverges() {
    assert_eq!(shown(r#"(3 / P("x") ^ 2).integral(2, "inf")"#), "3/2");
    refused(r#"(3 / P("x")).integral(2, "inf")"#, "grows without end, so the integral diverges");
}

/// The solutions of an equation in a stretch are a set: given in any order, they are the answer.
#[test]
fn solutions_in_a_stretch_are_taken_in_any_order() {
    let found = value("asin.all(root(3).div(2)).within(0, PI.mul(2))");
    assert!(matches!(found, math_engine_core::Value::Set(_)));
    let math = Some(math_engine_core::ShowAs::Math);
    assert!(found.matches_answer(r"\frac{\pi}{3}, \frac{2\pi}{3}", math, None).unwrap());
    assert!(found.matches_answer(r"\frac{2\pi}{3}, \frac{\pi}{3}", math, None).unwrap());
    assert!(!found.matches_answer(r"\frac{\pi}{3}", math, None).unwrap());
}

/// A root of a sum is finished when nothing is left to take out from under it: 2√(2 - √2), not √(8 - 4√2).
#[test]
fn a_root_of_a_sum_has_nothing_left_to_take_out() {
    let side = value("root(8 - 4 * root(2))");
    let math = Some(math_engine_core::ShowAs::Math);
    assert!(side.matches_answer(r"2\sqrt{2 - \sqrt{2}}", math, None).unwrap());
    assert!(!side.matches_answer(r"\sqrt{8 - 4\sqrt{2}}", math, None).unwrap());
    assert!(!side.matches_answer(r"\sqrt{4(2 - \sqrt{2})}", math, None).unwrap());
    assert!(value("root(2 + root(2))").matches_answer(r"\sqrt{2 + \sqrt{2}}", math, None).unwrap());
}

/// Past degree 16 the roots in a stretch are counted by Descartes' rule of signs: one sign change is one root. A
/// loan's yearly rate is such a root.
#[test]
fn a_root_past_degree_sixteen_is_found_where_it_is_proved_alone() {
    let x = r#"let x = P("x")"#;
    assert_eq!(shown(&format!("{x}\nrounded(zero(x ^ 24 - 2, 1, 2), 0.0001)")), "10293/10000");
    assert_eq!(shown(&format!("{x}\nrounded(zeros(x ^ 17 - 2 * x, -2, 2), 0.01)")), "-26/25, 0, 26/25");
    let rate = r#"let grown = 1 + P("y") / 12
let paid = 110 * sum(map(range(24), "k", grown ^ k))
rounded(zero(paid - 2400 * grown ^ 24, 0.0012, 12), 0.0001)"#;
    assert_eq!(shown(rate), "233/2500");
}

/// A repeated root past degree 16 never counts down to one, and is found once the polynomial takes each root once, as
/// it is below degree 16.
#[test]
fn a_repeated_root_past_degree_sixteen_is_one_root() {
    assert_eq!(shown("let x = P(\"x\")\nrounded(zero((x - F(1, 3)) ^ 2 * (x ^ 15 - 3), 0, 1), 0.01)"), "33/100");
}

/// A region is read back as the engine writes it: two stretches joined by \text{ or }, in LaTeX, are one answer.
#[test]
fn a_region_is_read_as_the_key_writes_it() {
    let between = value(r#"P(1, 0, -5, 0, 6).where("<", 0)"#);
    let math = Some(math_engine_core::ShowAs::Math);
    for stated in [
        r"-\sqrt{3} < x < -\sqrt{2} \text{ or } \sqrt{2} < x < \sqrt{3}",
        r"-\sqrt{3} < x < -\sqrt{2} or \sqrt{2} < x < \sqrt{3}",
        &between.format_latex(math).unwrap(),
    ] {
        assert!(between.matches_answer(stated, math, None).unwrap(), "{stated}");
    }
    assert!(!between.matches_answer(r"\sqrt{2} < x < \sqrt{3}", math, None).unwrap());
}

/// A product is written as a book writes it: two brackets with letters in them side by side, and a number before a
/// bracket beside it, while a product of numbers keeps its sign.
#[test]
fn a_written_product_puts_brackets_side_by_side() {
    let x = r#"let x = P("x")"#;
    assert_eq!(value(&format!("{x}\nProduct(x - 2, x + 2)")).format_latex(None).unwrap(), "(x - 2)(x + 2)");
    assert_eq!(value(&format!("{x}\nProduct(3, x + 2)")).format_latex(None).unwrap(), "3(x + 2)");
    assert_eq!(value("Product(Sum(2, 3), Sum(4, 5))").format_latex(None).unwrap(), r"(2 + 3) \times (4 + 5)");
}

/// A degree sign in LaTeX ends with a space before the letter after it, as \pi does: 135^\circ k, never \circk.
#[test]
fn a_degree_sign_is_kept_apart_from_the_letter_after_it() {
    let latex = value("atan.all(-1).inDegrees()").format_latex(None).unwrap();
    assert!(latex.contains(r"^\circ k") && !latex.contains(r"\circk"), "{latex}");
}

/// A polynomial in several letters is factored completely, and the answer is matched in any order of its factors.
#[test]
fn a_polynomial_in_several_letters_is_factored() {
    let math = Some(math_engine_core::ShowAs::Math);
    for (check, answer) in [
        (r#"let a = P("a")
let b = P("b")
let x = P("x")
let y = P("y")
(3 * a * x + 6 * a * y - 2 * b * x - 4 * b * y).factored()"#, "(3a - 2b)(x + 2y)"),
        (r#"let a = P("a")
let b = P("b")
let c = P("c")
(a ^ 2 + b ^ 2 + c ^ 2 + 2 * a * b + 2 * b * c + 2 * a * c).factored()"#, "(a + b + c)^2"),
        (r#"let a = P("a")
let b = P("b")
let x = P("x")
let y = P("y")
(x ^ 2 * y ^ 2 - 16 * a ^ 2 * b ^ 2).factored()"#, "(xy + 4ab)(xy - 4ab)"),
    ] {
        let factored = value(check);
        assert!(factored.matches_answer(answer, math, None).unwrap(), "{answer}: {}", factored.format_latex(math).unwrap());
        assert!(!factored.matches_answer("x^2y^2 - 16a^2b^2", math, None).unwrap());
    }
}

/// A network's roads have no order of their own, so a set of them is a network too, and each set of roads can be
/// tried: the least tree is the least total of the sets that join every town with one road fewer than the towns.
#[test]
fn a_network_is_made_of_a_set_of_roads() {
    assert_eq!(value(r#"Network(SetOf(["AB 4", "BC 2", "AC 5"])).total()"#), value("11"));
    let least = r#"let roads = ["AB 4", "BC 2", "AC 5", "CD 1", "BD 7"]
let towns = Network(roads).vertices()
let trees = filter(SetOf(roads).subsets(), "some", len(some) == len(towns) - 1 && Network(some).connected() && Network(some).vertices() == towns)
min(map(trees, "some", Network(some).total()))"#;
    assert_eq!(value(least), value(r#"Network(["AB 4", "BC 2", "AC 5", "CD 1", "BD 7"]).tree().weight"#));
    assert_eq!(value(least), value("7"));
}

/// A schedule lists every chain of jobs, from a job with none before it to one with none after it, and the longest
/// chain is the schedule's length.
#[test]
fn a_schedule_lists_every_chain_of_jobs() {
    let jobs = r#"Schedule(["A 3", "B 2", "C 4 A", "D 1 A B", "E 5 C D"])"#;
    assert_eq!(shown(&format!("{jobs}.paths()")), shown(r#"[["A", "C", "E"], ["A", "D", "E"], ["B", "D", "E"]]"#));
    let longest = format!("let jobs = {jobs}\nmax(map(jobs.paths(), \"chain\", sum(map(chain, \"name\", jobs.job(name).time))))");
    assert_eq!(value(&longest), value(&format!("{jobs}.length()")));
    assert_eq!(value(&longest), value("12"));
}

/// Two columns to match: a thing with no match, or with more than one, is named as the first column writes it.
#[test]
fn a_pairing_names_the_thing_it_cannot_match() {
    assert_eq!(shown(r#"pairing([["2(x + 3)", "x + x", "3/4"], ["2x", "0.75", "2x + 6"]])"#), shown("[3, 1, 2]"));
    refused(r#"pairing([["2(x + 3)", "x + x", "3/4"], ["2x", "0.8", "2x + 6"]])"#,
        r#"nothing in the second column is equal to thing 3 of the first, "3/4"."#);
    refused(r#"pairing([["x + x", "3"], ["2x", "x * 2"]])"#, r#"more than one thing in the second column is equal to thing 1 of the first, "x + x"."#);
}

/// An equation with a side written as a model writes it is printed as written (a number beside its letter, 7n), and
/// is the same equation stated another way when it says the same of its letter.
#[test]
fn an_equation_written_as_a_model_is_the_same_however_it_is_arranged() {
    let model = value(r#"Equation(Product(7, "n"), 56)"#);
    assert_eq!(model.format_as(None).unwrap(), "7n = 56");
    for same in ["7 × n = 56", "56 = 7 × n", "56 ÷ n = 7", "n × 7 = 56", "7n = 56"] {
        assert!(model.matches_answer(same, None, None).unwrap(), "{same}");
    }
    for other in ["7 + n = 56", "56 ÷ n = 8", "7 × m = 56", "7 × n"] {
        assert!(!model.matches_answer(other, None, None).unwrap(), "{other}");
    }
    assert_eq!(shown(r#"Equation(Sum(7, "n"), 56)"#), "7 + n = 56");
}

#[test]
fn a_kept_expression_of_any_kind_can_be_set_inside_other_math() {
    // A text sets a kept expression inside other math, bracketed where it must be: {kept.f}^2 is ((x + 2)(x - 2))^2.
    for src in [
        r#"keep("f", P("x^2 - 4").factored())"#,
        r#"keep("f", P(1, 0, -9).div(P(1, 5, 6)))"#,
        r#"keep("f", P("x") * P("y") + 1)"#,
        r#"keep("f", sin(P("x")))"#,
        r#"keep("f", P(1, 2))"#,
        r#"keep("f", F(3, 4))"#,
    ] {
        let out = run(src, None, None).unwrap_or_else(|e| panic!("{src:?} was refused: {e}"));
        assert!(out.kept["f"].expression, "{src:?} kept {:?} as no expression", out.kept["f"].value);
    }
    let out = run(r#"keep("f", "a word")"#, None, None).unwrap();
    assert!(!out.kept["f"].expression);
}

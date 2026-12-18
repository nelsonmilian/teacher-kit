//! The checker's helpers and its calculus: what they give, and what they refuse with the words that say what to
//! write instead.
use math_engine_core::Value;
use math_engine_dsl::run;

fn eval(src: &str) -> Value {
    run(src, None, None)
        .unwrap_or_else(|e| panic!("{src}: {e}"))
        .value
}
fn gives(src: &str, expected: &str) {
    assert_eq!(eval(src).format_as(None).unwrap(), expected, "{src}");
}
fn same(src: &str, expected: &str) {
    let (got, want) = (eval(src), eval(expected));
    assert!(
        math_engine_dsl::eval::values_equal(&got, &want).unwrap_or(false),
        "{src}: got {got}, expected {want}"
    );
}
fn refused(src: &str, words: &[&str]) {
    let why = match run(src, None, None) {
        Ok(out) => panic!("{src}: accepted as {}", out.value),
        Err(e) => e.to_string(),
    };
    for w in words {
        assert!(why.contains(w), "{src}: {why:?} does not say {w:?}");
    }
}

#[test]
fn picking_more_things_than_there_are_is_refused_and_the_order_of_the_two_numbers_said() {
    refused("choose(3, 5)", &["there are only 3 things to choose from", "at most the first", "choose(5, 3) is 10"]);
    refused("arrange(3, 5)", &["there are only 3 things to arrange", "arrange(5, 3) is 60"]);
    refused("choose(P(3), 5)", &["there are only 3 things to choose from"]);
    gives("choose(5, 3)", "10");
    gives("choose(5, 5)", "1");
    gives("arrange(5, 3)", "60");
    gives("arrange(4, 0)", "1");
    // With a letter for how many there are, the count is a polynomial and no number is too large.
    gives(r#"choose(P("n"), 2)"#, "(1/2)n^2 - (1/2)n");
}

#[test]
fn a_sum_that_ends_before_it_starts_is_refused_and_one_that_ends_one_before_has_no_terms() {
    refused(
        r#"sigma(P("i"), "i", 5, 2)"#,
        &["the last end, 2, is before the first, 5", r#"sigma(f, "i", 2, 5)"#],
    );
    refused(r#"sigma(P("i") ^ 2, "i", 10, -3)"#, &["the last end, -3, is before the first, 10"]);
    gives(r#"sigma(P("i"), "i", 3, 2)"#, "0");
    gives(r#"sigma(P("i"), "i", 2, 5)"#, "14");
}

#[test]
fn a_sum_to_a_letter_of_a_term_that_is_neither_a_polynomial_nor_geometric_says_what_it_adds() {
    refused(
        r#"sigma(1 / P("i"), "i", 1, P("n"))"#,
        &["Expected a geometric series.", r"\frac{1}{i} is neither", r#"sigma(f, "i", 1, 10)"#],
    );
    refused(r#"sigma(sin(P("k")), "k", 1, P("n"))"#, &["Use a geometric series with an affine exponent.", "is neither"]);
    gives(r#"sigma(1 / P("i"), "i", 1, 4)"#, "25/12");
}

#[test]
fn a_zero_is_found_by_bounds_where_solving_exactly_is_past_the_work_limit() {
    // A loan of 10,000 repaid with 36 payments of 305 a month: the yearly rate r and the monthly one i.
    let yearly = r#"let r = P("r")
rounded(zero(305 * (1 - (1 + r / 12) ^ -36) / (r / 12) - 10000, 0.001, 1), 0.0001)"#;
    gives(yearly, "617/10000");
    let monthly = r#"let i = P("i")
let owed = 305 * (1 - (1 + i) ^ -36) / i - 10000"#;
    gives(&format!("{monthly}\nrounded(zero(owed, 0.0001, 1), 0.00001)"), "257/50000");
    gives(&format!("{monthly}\nround(zero(owed, 0.0001, 1), 5)"), "257/50000");
    // Each crossing is counted, a zero at a simple fraction among them.
    let two = r#"let x = P("x")
let f = (x - 1 / 3) * (x - 1 / 2) * (1 + x) ^ -36"#;
    gives(&format!("{two}\nrounded(zeros(f, 0, 1), 0.0001)"), "3333/10000, 1/2");
    refused(&format!("{two}\nrounded(zero(f, 0, 1), 0.0001)"), &["exactly one zero"]);
    // A zero that only touches, or a break, is not taken for a crossing: the refusal says what to give instead.
    refused(
        "let x = P(\"x\")\nrounded(zero((x - 1 / 3) ^ 2 * (1 + x) ^ -36, 0, 1), 0.0001)",
        &["only touches zero or breaks off", "Give two ends closer around one crossing"],
    );
    refused(
        "let x = P(\"x\")\nrounded(zero(1 / (x - 1 / 2) + (1 + x) ^ -36, 0, 1), 0.0001)",
        &["Give two ends closer around one crossing"],
    );
}

#[test]
fn a_difference_quotient_has_no_value_at_h_0_and_its_limit_in_h_keeps_x_a_letter() {
    let quotient = |f: &str| {
        format!("let x = P(\"x\")\nlet h = P(\"h\")\nlet f = {f}\nlet q = (f.at(record(\"x\", x + h)) - f) / h\n")
    };
    let poly = quotient("3 * x ^ 2 - 5 * x + 1");
    gives(&format!("{poly}q"), "3h + 6x - 5");
    refused(
        &format!("{poly}q.at(record(\"h\", 0))"),
        &["division by zero", "no value where h = 0", r#"take the limit: limit(f, "h", 0)"#],
    );
    gives(&format!("{poly}limit(q, \"h\", 0)"), "6x - 5");
    gives(&format!("{poly}limit(q, \"h\", 0, \"+\")"), "6x - 5");
    let over = quotient("1 / x");
    refused(&format!("{over}q.at(record(\"h\", 0))"), &[r#"limit(f, "h", 0)"#]);
    same(&format!("{over}limit(q, \"h\", 0)"), "-1 / P(\"x\") ^ 2");
    same(&format!("{}limit(q, \"h\", 0)", quotient("x ^ 3")), "3 * P(\"x\") ^ 2");
    // One letter: the limit as limit(f, 1) takes it, and the hint at the point leaves the letter unnamed.
    gives("let x = P(\"x\")\nlimit((x ^ 2 - 1) / (x - 1), \"x\", 1)", "2");
    refused("P(1, 0, -16).div(P(1, -1, -12)).at(-3)", &["division by zero", "take the limit: limit(f, -3)"]);
    // Where the bottom comes to 0 for every x, there is no limit as one expression in x.
    refused(
        "let x = P(\"x\")\nlet h = P(\"h\")\nlimit(x / h, \"h\", 0)",
        &["comes to 0 for every value of x", "no limit as one expression in x"],
    );
    same("let x = P(\"x\")\nlet h = P(\"h\")\nlimit((x * h + 1) / (2 * h + x), \"h\", \"inf\")", "P(\"x\") / 2");
    gives("let x = P(\"x\")\nlimit(x ^ 2, \"h\", 0)", "x^2");
    // "inf" in second place is where the one letter goes, not a letter named.
    gives("limit((2 * P(\"x\") + 1) / (3 * P(\"x\") - 1), \"inf\")", "2/3");
    refused(
        "let x = P(\"x\")\nlet h = P(\"h\")\nlimit((sin(x + h) - sin(x)) / h, \"h\", 0)",
        &["one polynomial over another", "Give x a value first"],
    );
    refused("let x = P(\"x\")\nlimit(x ^ 2, \"x\")", &[r#"limit(f, "x", 0)"#]);
    refused("let x = P(\"x\")\nlimit(x ^ 2, 2, \"+\", 3)", &[r#"limit(f, "h", 0)"#]);
}

#[test]
fn a_factorial_with_a_letter_is_divided_by_another_before_any_other_arithmetic() {
    for src in ["factorial(n) * 3", "3 + factorial(n)", "factorial(n) - 1", "2 / factorial(n)"] {
        refused(
            &format!("let n = P(\"n\")\n{src}"),
            &["n! cannot be worked out while it has a letter in it", "factorial(n) / factorial(n - 2) is n^2 - n"],
        );
    }
    refused("let n = P(\"n\")\nfactorial(n + 1) * 2", &["(n + 1)! cannot be worked out"]);
    same("let n = P(\"n\")\nfactorial(n) / factorial(n - 2) * 3", "3 * P(\"n\") ^ 2 - 3 * P(\"n\")");
}

#[test]
fn powers_of_sine_and_cosine_have_antiderivatives_by_reduction() {
    let x = "let x = P(\"x\")\n";
    for (f, low, high, area) in [
        ("sin(x) ^ 4", "0", "PI", "PI * 3 / 8"),
        ("sin(x) ^ 4", "0", "PI / 2", "PI * 3 / 16"),
        ("sin(x) ^ 6", "0", "PI / 2", "PI * 5 / 32"),
        ("sin(x) ^ 3", "0", "PI", "4 / 3"),
        ("cos(x) ^ 5", "0", "PI / 2", "8 / 15"),
        ("cos(x) ^ 7", "0", "PI / 2", "16 / 35"),
        ("cos(2 * x) ^ 4", "0", "PI / 4", "PI * 3 / 32"),
    ] {
        same(&format!("{x}({f}).integral({low}, {high})"), area);
    }
    // Every antiderivative too, whatever form it prints in: its own ends give the areas above.
    for f in ["sin(x) ^ 4", "sin(x) ^ 3", "cos(x) ^ 5", "cos(2 * x + 1) ^ 3"] {
        let whole = eval(&format!("{x}({f}).integral()")).format_as(None).unwrap();
        assert!(whole.ends_with("+ C") && !whole.contains("integral"), "{f}: {whole}");
    }
    // Past the highest power taken, the refusal names the function and says how to get an area.
    refused(
        &format!("{x}(sin(x) ^ 20).integral()"),
        &["No elementary antiderivative in this class.", "is past what is worked out here", "integral(f, low, high)"],
    );
}

#[test]
fn an_antiderivative_past_what_is_worked_out_is_refused_by_name_with_the_way_to_an_area() {
    let x = "let x = P(\"x\")\n";
    for (f, name) in [
        ("exp(x ^ 2)", "The antiderivative of e^"),
        ("sin(x) / x", r"The antiderivative of \frac{\sin x}"),
        ("1 / ln(x)", "is past what is worked out here"),
    ] {
        refused(
            &format!("{x}({f}).integral()"),
            &["No elementary antiderivative in this class.", name, "rounded(integral(f, 0, 1), 0.001)"],
        );
    }
    refused(&format!("{x}exp(x ^ 2).integral(\"x\")"), &["The antiderivative of e^", "is past what is worked out here"]);
    refused(
        "P(3, -4, 5).integral(1)",
        &["integral takes both ends, as f.integral(0, 2)", "f.integral()"],
    );
    refused("integral(P(3, -4, 5))", &["integral takes the function and both ends, as integral(f, 0, 2)"]);
}

#[test]
fn an_area_across_a_break_says_where_the_function_breaks_off() {
    let x = "let x = P(\"x\")\n";
    refused(
        &format!("{x}(sec(x) ^ 2).integral(0, 2)"),
        &["Between 0 and 2 this function breaks off", r"where \cos x is 0", "Split it where it breaks"],
    );
    refused(
        &format!("{x}(sec(x * 3) ^ 2 - x / (x ^ 2 + 3)).integral(1 / 2, 5 / 4)"),
        &["Between", "this function breaks off, where", "is 0"],
    );
    refused(&format!("{x}ln(x - 1).integral(0, 2)"), &["breaks off, where x - 1 is 0"]);
    gives(&format!("{x}(sec(x) ^ 2).integral(0, 1)"), r"\tan 1");
}

#[test]
fn n_th_term_of_terms_with_no_polynomial_or_ratio_rule_says_so() {
    for terms in ["[1, 1, 2, 3, 5, 8]", "[1, 2, 3, 5, 8, 13]", "[1, 4, 9]"] {
        refused(
            &format!("nthTerm({terms})"),
            &["do not confirm a polynomial or geometric rule", "nor does each step multiply by one ratio", "Give more terms"],
        );
    }
    refused("nthTerm([1, 1, 2, 3, 5, 8])", &["Any 6 numbers fit a polynomial of degree 5"]);
    gives("nthTerm([3, 7, 11, 15])", "4n - 1");
    gives("nthTerm([5, 5, 5])", "5");
}

#[test]
fn two_r_and_pi_r_are_like_terms_and_count_as_one() {
    // Not a gap: π is a number, so 2r + πr is (2 + π)r, one term, as 2x + 3x is.
    let r = "let r = P(\"r\")\n";
    gives(&format!("{r}(2 * r + PI * r).termCount()"), "1");
    gives(&format!("{r}(2 * r + PI * r).coef(1)"), "2 + π");
    gives(&format!("{r}(2 * r + PI * r + 3).termCount()"), "2");
    gives("P(\"2x + 3x\").termCount()", "1");
}

#[test]
fn an_angle_in_radians_that_is_no_multiple_of_pi_is_given_in_degrees() {
    same("in_degrees(1)", "180 / PI");
    same("in_degrees(1 / 2)", "90 / PI");
    gives("in_degrees(PI / 6)", "30");
    gives("in_degrees(0)", "0");
    refused("in_degrees(P(\"x\"))", &["takes an angle in radians", "PI / 6"]);
}

#[test]
fn helpers_given_too_little_say_what_they_take() {
    refused("apportion([5, 5], 3)", &["apportion takes the populations, the seats and the method", "\"hamilton\""]);
    refused("power([3, 2, 1], 4)", &["power takes the weights, the quota and the index", "\"banzhaf\""]);
    refused("Data([1, 2, 3]).sd()", &[r#""sample" divides by one less than the count"#, r#".sd("sample")"#]);
    refused("Data([1, 2, 3]).variance()", &[r#"Data([2, 4, 6]).variance("sample")"#]);
    refused("Data([1, 2, 3]).sd(\"all\")", &["Specify sample or population", r#""population" by the count"#]);
    gives("Data([2, 4, 6]).variance(\"sample\")", "4");
    refused(
        "holes(P(1, 0, -1) / P(1, -1), 1)",
        &["holes takes the top and the bottom as they are written", "holes(P(1, 0, -1), P(1, -1))"],
    );
    refused(
        "let x = P(\"x\")\nPiecewise([x, x.where(\"<\", 2)])",
        &["Piecewise takes its pieces, each a rule and where it holds", "This is one piece"],
    );
    refused("P(\"\\\\pi\")", &["π is the number PI and not a letter", "PI * P(\"r\") ^ 2"]);
    refused("P(\"π\")", &["π is the number PI and not a letter"]);
    refused(
        "let x = P(\"x\")\nasymptotes(x * PI / (x - 2))",
        &["Cannot find the asymptotes of", "worked out in whole numbers and fractions", "a root or π beside a letter"],
    );
}

#[test]
fn a_tiny_difference_between_two_functions_is_found_at_an_angle_with_exact_values() {
    for src in [
        r#"sin(P("x")).mul(F(1, 10).pow(50)).eq(0)"#,
        r#"sin(P("x")).mul(F(1, 10).pow(50).add(1)).eq(sin(P("x")))"#,
        r#"cos(P("x").sub(PI.div(2))).eq(sin(P("x")).neg())"#,
    ] {
        gives(src, "false");
    }
    gives(r#"sin(P("x")).eq(cos(P("x").sub(PI.div(2))))"#, "true");
    gives(r#"cos(P("2x")).eq(cos(P("x")).pow(2).mul(2).sub(1))"#, "true");
    // The sign compares numbers; whether two are the same function is asked with .eq.
    refused(r#"sin(P("x")) * 10 ^ -50 == 0"#, &["needs a point", "f.eq(g)"]);
    gives(r#"(sin(P("x")) * 10 ^ -50).eq(0)"#, "false");
}

/// Work done in whole numbers and fractions refuses a polynomial with π or a root beside a letter by name, and shows
/// how to take the π out first; a limit with one is worked out, where it grows without end too.
#[test]
fn pi_beside_a_letter_is_taken_out_first_and_a_limit_with_it_is_worked_out() {
    let cubic = "let x = P(\"x\")\n(PI * x ^ 3 - 3 * PI * x)";
    let said = ["here: that is worked out in whole numbers and fractions", "a root or π beside a letter", "take it out first"];
    for (method, doing, example) in [
        ("turningPoints()", "Cannot find the turning points of", "so for πx^3 - 3πx it is (-1, 2π), (1, -2π)."),
        ("maxima()", "Cannot find the maxima of", "(P(\"x\") ^ 3 - 3 * P(\"x\")).maxima() is (-1, 2)"),
        ("minima()", "Cannot find the minima of", "it is (1, -2π)."),
        ("inflections()", "Cannot find the inflection points of", ".inflections() is (0, 0)"),
        ("quotient(x - 1)", "Cannot divide", "they are π(x + 1) and 2π."),
        ("remainder(x - 1)", "Cannot divide", "its .remainder(P(\"x\") - 1) is 2"),
        ("dividedBy(x - 1)", "Cannot divide", "quotient and remainder alike"),
        ("multiplicity(0)", "Cannot count a root of", "((P(\"x\") - 1) ^ 2).multiplicity(1) is 2."),
        ("vertexForm()", "Cannot find the vertex form of", "is π(x - 2)^2 - 4π."),
    ] {
        let mut words = vec![doing, example];
        words.extend(said);
        refused(&format!("{cubic}.{method}"), &words);
    }
    refused("(PI * P(\"r\") ^ 2 - 50).vertex()", &[r"Cannot find the vertex of \pi r^2 - 50 here", "(2, -4π)"]);
    refused(
        "let x = P(\"x\")\nasymptotes(x * PI / (x - 2))",
        &["are those of x/(x - 2), with the y-values times π."],
    );
    // What each example says, worked out.
    let x = "let x = P(\"x\")\n";
    gives(&format!("{x}(x ^ 3 - 3 * x).turningPoints()"), "(-1, 2), (1, -2)");
    gives(&format!("{x}(x ^ 3 - 3 * x).maxima()"), "(-1, 2)");
    gives(&format!("{x}(x ^ 3 - 3 * x).minima()"), "(1, -2)");
    gives(&format!("{x}(x ^ 3 - 3 * x).inflections()"), "(0, 0)");
    gives(&format!("{x}(x ^ 2 + 1).quotient(x - 1)"), "x + 1");
    gives(&format!("{x}(x ^ 2 + 1).remainder(x - 1)"), "2");
    gives(&format!("{x}((x - 1) ^ 2).multiplicity(1)"), "2");
    gives(&format!("{x}(x ^ 2 - 4 * x).vertex()"), "(2, -4)");
    // A limit with π or a root beside a letter, where the bottom comes to 0 and the top does not.
    for (src, expected) in [
        ("limit(PI * x / (x - 2), 2, \"+\")", "∞"),
        ("limit(PI * x / (x - 2), 2, \"-\")", "-∞"),
        ("limit(PI * x / (x - 2), 2)", "does not exist"),
        ("limit((PI * x + 1) / (x - 2), 2)", "does not exist"),
        ("limit(PI * x / (x - 2) ^ 2, 2)", "∞"),
        ("limit(-PI * x / (x - 2) ^ 2, 2)", "-∞"),
        ("limit(x / (x - PI), PI, \"+\")", "∞"),
        ("limit(x / (x - PI), PI, \"-\")", "-∞"),
        ("limit(sqrt(2) * x / (x ^ 2 - 2), -sqrt(2), \"-\")", "-∞"),
        ("limit((PI * x ^ 3 + x) / (x ^ 2 - 4), -2, \"+\")", "∞"),
        ("limit((PI * x - PI) / (x ^ 2 - 2 * x + 1), 1)", "does not exist"),
    ] {
        gives(&format!("{x}{src}"), expected);
    }
    same(&format!("{x}limit(PI * x / (x - 2), 3)"), "3 * PI");
    same(&format!("{x}limit((x ^ 2 - PI ^ 2) / (x - PI), PI)"), "2 * PI");
}

/// Past degree 2, a number every term holds is taken out and the rest solved in whole numbers and fractions: the roots
/// of πx^3 - 3πx are those of x^3 - 3x. Where the terms hold none, the refusal says so, and the roots come as decimals
/// between two ends.
#[test]
fn roots_past_degree_two_take_out_the_number_every_term_holds() {
    let x = "let x = P(\"x\")\n";
    for (src, expected) in [
        ("(PI * x ^ 3 - 3 * PI * x).roots()", "-√3, 0, √3"),
        ("(PI * x ^ 3 - 3 * PI * x).complexRoots()", "-√3, 0, √3"),
        ("(sqrt(2) * x ^ 4 - 5 * sqrt(2) * x ^ 2 + 4 * sqrt(2)).roots()", "-2, -1, 1, 2"),
        ("(PI * (x - 1) ^ 2 * (x + 2)).roots()", "-2, 1"),
        ("(x ^ 3 * PI - 2 * PI).roots()", "∛2"),
        ("(PI * x ^ 3 + PI).complexRoots()", "-1, 1/2 - i·√3 / 2, 1/2 + i·√3 / 2"),
        // Where it is below or above zero, from the same roots: a double root does not change the sign.
        ("(PI * x ^ 3 - 3 * PI * x).where(\"<\", 0)", "(-∞, -√3) ∪ (0, √3)"),
        ("(PI * (x - 1) ^ 2 * (x + 2)).where(\">\", 0)", "(-2, 1) ∪ (1, ∞)"),
        ("(-PI * x ^ 3 + PI * x).where(\">=\", 0)", "(-∞, -1] ∪ [0, 1]"),
    ] {
        gives(&format!("{x}{src}"), expected);
    }
    for src in ["(PI * x ^ 3 - x).roots()", "(PI * x ^ 3 - x).where(\"<\", 0)", "x.pow(3).mul(PI).sub(1).roots()"] {
        refused(
            &format!("{x}{src}"),
            &[
                "Cannot find the roots of",
                "past degree 2 that is worked out in whole numbers and fractions",
                "a root or π beside a letter that its terms do not all hold",
                "the roots of πx^3 - 3πx are those of x^3 - 3x",
                "rounded(zeros(PI * P(\"x\") ^ 3 - P(\"x\"), -2, 2), 0.01) is -0.56, 0, 0.56.",
            ],
        );
    }
    // What the refusal says, worked out: the roots of πx^3 - x are 0 and ±1/√π, about ±0.56.
    same("rounded(zeros(PI * P(\"x\") ^ 3 - P(\"x\"), -2, 2), 0.01)", "[-0.56, 0, 0.56]");
    same(&format!("{x}rounded(zero(PI * x ^ 3 - x - 1, 0, 2), 0.001)"), "0.836");
}

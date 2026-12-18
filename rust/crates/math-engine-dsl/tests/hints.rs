//! A refusal says what to write instead: a number written with a decimal comma, the square root or a part of a
//! complex number, an equation solved for a letter it lacks or with no one solution, a line that goes straight up, and
//! a family of angles built from what does not make one. Each example a refusal gives is worked out here as well, so
//! the advice stays true.
use math_engine_dsl::run;

fn shows(src: &str, key: &str) {
    let value = run(src, None, None).unwrap_or_else(|e| panic!("{src}: {e}")).value;
    assert_eq!(value.format_as(None).unwrap(), key, "{src}");
}

fn states(src: &str, answer: &str) {
    let v = run(src, None, None).unwrap_or_else(|e| panic!("{src}: {e}")).value;
    assert!(v.matches_answer(answer, None, None).unwrap_or(false), "{src} should be {answer}, got {v}");
}

/// Refused, with every one of these words in what it says.
#[track_caller]
fn refuses(src: &str, words: &[&str]) -> String {
    match run(src, None, None) {
        Ok(out) => panic!("{src} gave {}", out.value),
        Err(e) => {
            let said = e.to_string();
            for w in words {
                assert!(said.contains(w), "{src} said {said:?}, without {w:?}");
            }
            said
        }
    }
}

#[test]
fn a_number_written_with_a_decimal_comma_is_told_to_write_a_point() {
    refuses(r#"F("2,5")"#, &["Cannot make a number from 2,5", "A check writes a decimal with a point", r#"F("2.5")"#]);
    refuses(r#"F(" -2,50 ")"#, &[r#"F("-2.50")"#]);
    // Wherever a number is read from text.
    refuses(r#"sqrt("2,5")"#, &[r#"F("2.5")"#]);
    // Commas at the thousands are a number, and text that is no number is not told about a point.
    shows(r#"F("12,500")"#, "12500");
    shows(r#"F("2.5") * 3"#, "15/2");
    let said = refuses(r#"F("2,5,1")"#, &["invalid number"]);
    assert!(!said.contains("with a point"), "{said}");
}

#[test]
fn a_square_root_below_zero_points_to_the_complex_one() {
    for src in ["sqrt(-4)", "root(-4)", "(-4) ^ (1 / 2)", "sqrt(Complex(-4, 0))"] {
        refuses(src, &["The square root of -4 is not a real number", "Complex.root(-4) is the complex one"]);
    }
    refuses("sqrt(-4 / 9)", &["Complex.root(-4/9)"]);
    refuses("sqrt(1 - sqrt(2))", &["is not a real number", "Complex.root(z)", "Complex.root(-4) is 2i"]);
    states("Complex.root(-4)", "2i");
    states("Complex.root(-4 / 9)", "2/3 i");
    // An odd root of a number below zero is real, and another even root has no complex helper to point to.
    shows("root(-8, 3)", "-2");
    let said = refuses("root(-16, 4)", &["not real"]);
    assert!(!said.contains("Complex.root"), "{said}");
}

#[test]
fn a_complex_number_where_a_real_one_goes_is_told_to_take_a_part() {
    for (src, helper) in [("rounded(Complex(1, 2), 0.1)", "rounded"), ("floor(I)", "floor"), ("Complex(1, 2).ceil()", "ceil")] {
        refuses(src, &["is a complex number", &format!("{helper} takes a real one"), "z.re(), z.im() or z.abs()"]);
    }
    refuses("round(Complex(1, 2))", &["1 + 2i is a complex number"]);
    shows("rounded(Complex(1, 2).abs(), 0.01)", "56/25");
    shows("rounded(Complex(1, 2).re(), 0.01)", "1");
}

#[test]
fn a_complex_number_takes_a_whole_power_and_zero_has_no_angle() {
    refuses("I ^ (1 / 2)", &["A complex number takes a whole power", "1/2 is not whole", "Complex.root(z)"]);
    let said = refuses("Complex(1, 1) ^ (1 / 3)", &["1/3 is not whole"]);
    assert!(!said.contains("Complex.root"), "{said}");
    states("I ^ 23", "-i");
    states("Complex.root(Complex(3, 4))", "2 + i");
    refuses("Complex(0, 0).arg()", &["Zero has no angle", "a number other than 0"]);
    states("Complex(-1, 1).arg()", r"\frac{3\pi}{4}");
}

#[test]
fn an_equation_is_solved_only_for_a_letter_it_has() {
    refuses(r#"Equation(P("x"), 4).solvedFor("y")"#, &["There is no y in this equation", r#".solvedFor("x")"#]);
    refuses(r#"Equation(P("x") * 2 + P("z"), 4).solvedFor("y")"#, &["There is no y"]);
    refuses(r#"Equation(sin(P("t")), 1 / 2).solvedFor("x")"#, &["There is no x", r#".solvedFor("t")"#]);
    refuses(r#"Equation(P("x") ^ 2 + 1, 4 * P("x")).solvedFor("y")"#, &["There is no y"]);
    shows(r#"Equation(P("x") * 4 - P("y"), 4).solvedFor("y")"#, "y = 4x - 4");
}

#[test]
fn a_line_that_goes_straight_up_has_no_slope_and_is_given_its_equation() {
    for src in ["Point(1, 1).slope(Point(1, 3))", "slope(Point(1, 1), Point(1, 3))"] {
        refuses(src, &["The line through (1, 1) and (1, 3) goes straight up, so it has no slope", "x = 1", "Line(Point(1, 1), Point(1, 3))"]);
    }
    refuses("Point(1 / 2, 1).slope(Point(1 / 2, 3))", &["x = 1/2"]);
    refuses("Point(1, 1).slope(Point(1, 1))", &["one point", "two different points"]);
    shows("Line(Point(1, 1), Point(1, 3))", "x = 1");
    shows("Point(1, 1).slope(Point(4, 3))", "2/3");
}

#[test]
fn an_inverse_asked_for_an_angle_it_never_gives_has_no_solution() {
    refuses("asin(2)", &["asin takes a number from -1 to 1"]);
    refuses(r#"Equation(asin(P("x")), 2).solvedFor("x")"#, &["No number has an arcsine of 2", "from -π/2 to π/2", "no solution"]);
    refuses(r#"Equation(atan(P("x")), PI / 2).solvedFor("x")"#, &["No number has an arctangent of π/2", "never either one"]);
    refuses(r#"Equation(acos(P("x")), -PI).solvedFor("x")"#, &["No number has an arccosine of -π", "from 0 to π"]);
    // The value is the one left once what stands around the inverse is undone: 2 arcsin x + 1 = 7 is arcsin x = 3.
    refuses(r#"Equation(asin(P("x")) * 2 + 1, 7).solvedFor("x")"#, &["an arcsine of 3"]);
    refuses(r#"Equation(sin(P("x")), 2).solvedFor("x")"#, &["No angle has a sine of 2", "from -1 to 1"]);
    refuses(r#"Equation(abs(P("x") - 3), -2).solvedFor("x")"#, &["never below 0", "no solution"]);
    // One the inverse gives is solved.
    shows(r#"Equation(atan(P("x")), PI / 4).solvedFor("x")"#, "x = 1");
    shows(r#"Equation(asin(P("x") / 2), PI / 6).solvedFor("x")"#, "x = 1");
}

#[test]
fn a_letter_with_many_values_points_to_every_angle_or_both_cases() {
    refuses(r#"Equation(sin(P("x")), 1 / 2).solvedFor("x")"#, &["x is inside sin", "more than one value", "asin.all(1 / 2)", ".within(0, 2 * PI)"]);
    refuses(r#"Equation(cos(P("x") * 2), 1 / 2).solvedFor("x")"#, &["acos.all"]);
    refuses(r#"Equation(tan(P("x")), 1).solvedFor("x")"#, &["atan.all"]);
    refuses(r#"Equation(sec(P("x")), 2).solvedFor("x")"#, &["acos.all(1 / 2)"]);
    refuses(r#"Equation(abs(P("x")), 2).solvedFor("x")"#, &["x is inside | |", "two values", "solve(abs(x - 3) - 2)"]);
    // The examples they give are what the engine gives.
    shows("asin.all(1 / 2)", "π/6 + 2πk, 5π/6 + 2πk");
    shows("acos.all(1 / 2)", "π/3 + 2πk, 5π/3 + 2πk");
    shows("atan.all(1)", "π/4 + πk");
    shows("asin.all(1 / 2).within(0, 2 * PI)", "π/6, 5π/6");
    shows(r#"let x = P("x")
solve(abs(x - 3) - 2)"#, "1, 5");
}

#[test]
fn a_family_of_angles_that_cannot_be_made_says_why() {
    refuses("Every(1, 0)", &["Every takes a step that is not zero"]);
    refuses("Every(0, 1).and(Every(0, PI))", &["These steps do not fit together", "multiple of π"]);
    refuses(r#"Every(0, 1).and(Every(0, 1, "°"))"#, &["both in degrees or both in radians"]);
    refuses("Every(0, 1).and(Every(1 / 1000, 1000))", &["more than 360 starts"]);
    refuses(r#"asin.all(1 / 2).letter("i")"#, &["imaginary unit", r#".letter("n")"#]);
    refuses(r#"asin.all(1 / 2).letter("ab")"#, &["one small letter", r#""ab" is not one"#]);
    refuses("Every(0.34, 2 * PI).inDegrees()", &["no exact number of degrees"]);
    refuses(r#"Every(1, 2, "deg")"#, &[r#""°" where they are in degrees"#]);
    refuses(r#"Every(0, PI, "°")"#, &["A step of π is in radians"]);
    refuses("Every(PI, 2)", &["The steps here have no π, and π does", "Every(PI / 6, 2 * PI)"]);
    refuses("Every(1, 2).add(PI)", &["The steps here have no π"]);
    refuses("Every(sqrt(2), 2 * PI)", &["√2 is neither"]);
    refuses("asin.all(1 / 2).mul(PI)", &["π in them already", ".mul(2)"]);
    refuses(r#"Every(30, 360, "°").mul(PI)"#, &["A family in degrees takes no π"]);
    refuses("Every(1, 2).div(PI)", &["div(PI) takes a family of whole multiples of π"]);
    shows("Every(PI / 6, 2 * PI).div(PI)", "1/6 + 2k");
    refuses(r#"asin.all(1 / 2).within(0, 2 * PI, "[[")"#, &["within takes the two ends of a stretch"]);
    refuses("asin.all(1 / 2).mul(0)", &["not zero"]);
    for src in ["Every(1, 0)", "Every(0, 1).and(Every(0, PI))", r#"asin.all(1 / 2).letter("i")"#] {
        let said = refuses(src, &[]);
        assert!(!said.contains("compatible bases"), "{src}: {said}");
    }
    // The families the refusals show.
    shows("Every(PI / 6, 2 * PI)", "π/6 + 2πk");
    shows(r#"Every(30, 360, "°")"#, "30° + 360°k");
    shows(r#"asin.all(1 / 2).letter("n")"#, "π/6 + 2πn, 5π/6 + 2πn");
}

#[test]
fn the_facts_a_written_down_check_is_pointed_to_are_looked_up() {
    shows(r#"sides("hexagon")"#, "6");
    shows(r#"solid("cube").faces"#, "6");
    shows(r#"coin("dime")"#, "10");
    shows(r#"Amount(1, "week").to("days")"#, "7");
    let pieces = math_engine_dsl::pieces("known(6)");
    assert!(math_engine_dsl::looked_up_facts(&pieces).contains(r#"sides("hexagon")"#));
    assert_eq!(math_engine_dsl::looked_up_facts(&math_engine_dsl::pieces("6")), "");
}

#[test]
fn a_complex_number_is_not_ordered_and_is_told_to_compare_a_part_or_its_size() {
    for src in ["Complex(1, 2) < 3", "3 > I", "Complex(1, 2) <= I", "max(I, 2)"] {
        refuses(src, &["is a complex number, and complex numbers have no order", "Complex(1, 2).re() < 3", "Complex(1, 2).abs() < 3"]);
    }
    refuses("Complex(1, 2) < 3", &["1 + 2i is a complex number"]);
    // One with no imaginary part is the real number it is.
    shows("Complex(3, 0) < 4", "true");
    shows("4 < Complex(3, 0)", "false");
    // The comparisons it points to.
    shows("Complex(1, 2).re() < 3", "true");
    shows("Complex(1, 2).abs() < 3", "true");
}

#[test]
fn an_angle_with_no_exact_value_is_a_decimal_once_rounded() {
    refuses("Complex(3, 4).arg()", &["The angle of 3 + 4i has no exact value", "rounded(Complex(3, 4).arg(), 0.01) is 0.93", "53.1 in degrees"]);
    refuses("inDegrees(Complex(3, 4).arg())", &["rounded(inDegrees(Complex(3, 4).arg()), 0.1)"]);
    shows("rounded(Complex(3, 4).arg(), 0.01)", "93/100");
    shows("rounded(inDegrees(Complex(3, 4).arg()), 0.1)", "531/10");
    // Below the real line the angle is below 0, and past the line straight up it is past π/2.
    shows("rounded(Complex(3, -4).arg(), 0.01)", "-93/100");
    shows("rounded(Complex(-3, 4).arg(), 0.01)", "221/100");
    shows("rounded(Complex(1, 2).arg(), 0.001)", "1107/1000");
    // An exact angle stays exact.
    shows("Complex(1, 1).arg()", "π/4");
    shows("Complex(0, -2).arg()", "-π/2");
}

#[test]
fn a_letter_beside_another_letter_is_told_what_solved_for_undoes() {
    refuses(r#"Equation(atan(P("x")), P("y")).solvedFor("x")"#, &[
        "x is inside atan here, and the other side has a letter",
        "between -π/2 and π/2",
        "x is tan of the other side only where that is one of them",
        r#"Equation(atan(x), PI / 4).solvedFor("x") is x = 1"#,
    ]);
    refuses(r#"Equation(asin(P("t")), P("y") + 1).solvedFor("t")"#, &["t is inside asin", "from -π/2 to π/2", "is x = 1/2"]);
    refuses(r#"Equation(acos(P("x")), P("y")).solvedFor("x")"#, &["from 0 to π", r#"Equation(acos(x), PI / 3)"#]);
    refuses(r#"Equation(sin(P("x")), P("y")).solvedFor("x")"#, &["x is inside sin", "more than one value", "asin.all"]);
    refuses(r#"Equation(abs(P("x")), P("y")).solvedFor("x")"#, &["x is inside | |", "two values where the other side is above 0", "one where it is 0"]);
    // Stuck with another letter: the solver takes one letter, and solvedFor works where each step undoes.
    let said = refuses(r#"Equation(exp(P("x")) + P("x"), P("y")).solvedFor("x")"#, &[
        "x is not put on its own here by undoing one step at a time",
        "this one has y as well",
        r#"Equation(sqrt(x), y).solvedFor("x") is x = y^2"#,
    ]);
    assert!(!said.contains("Use an equation in one variable"), "{said}");
    // The examples they give.
    let letters = "let x = P(\"x\")\nlet y = P(\"y\")\n";
    shows(&format!(r#"{letters}Equation(atan(x), PI / 4).solvedFor("x")"#), "x = 1");
    shows(&format!(r#"{letters}Equation(asin(x), PI / 6).solvedFor("x")"#), "x = 1/2");
    shows(&format!(r#"{letters}Equation(acos(x), PI / 3).solvedFor("x")"#), "x = 1/2");
    states(&format!(r#"{letters}Equation(sqrt(x), y).solvedFor("x")"#), "x = y^2");
}

#[test]
fn a_size_of_zero_has_one_number() {
    shows(r#"Equation(abs(P("x") - 3), 0).solvedFor("x")"#, "x = 3");
    shows(r#"Equation(abs(P("x") * 2 + 1), 0).solvedFor("x")"#, "x = -1/2");
    shows(r#"Equation(abs(P("x") - 3) * 5, 0).solvedFor("x")"#, "x = 3");
}

#[test]
fn a_point_with_an_exact_coordinate_has_a_slope_a_distance_and_a_midpoint() {
    shows("Point(0, sqrt(2)).slope(Point(1, 3))", "3 - √2");
    shows("slope(Point(1, 1), Point(2, sqrt(2)))", "√2 - 1");
    shows("Point(0, 0).distance(Point(sqrt(2), sqrt(2)))", "2");
    shows("dist(Point(0, sqrt(2)), Point(1, sqrt(2)))", "1");
    shows("Point(0, sqrt(2)).midpoint(Point(2, -sqrt(2)))", "(1, 0)");
    states("Point(0, sqrt(2)).midpoint(Point(2, 3))", r"(1, \frac{3 + \sqrt{2}}{2})");
    refuses("Point(1, sqrt(2)).slope(Point(1, 3))", &["The line through (1, √2) and (1, 3) goes straight up, so it has no slope", "x = 1"]);
    refuses("Point(1, sqrt(2)).slope(Point(1, sqrt(2)))", &["(1, √2) twice is one point"]);
    refuses("Point(1, sqrt(2)).slope(5)", &["slope takes another point: Point(1, sqrt(2)).slope(Point(3, 4))"]);
    refuses("slope(Point(1, sqrt(2)), 5)", &["slope takes two points: slope(Point(1, sqrt(2)), Point(3, 4))"]);
    // Any other method says what such a point takes.
    let said = refuses("Point(1, sqrt(2)).add(Vector(1, 1))", &["add is not a method of a point here", "slope, distance and midpoint"]);
    assert!(!said.contains("Invalid method"), "{said}");
    // 3² + (6 - √2)² = 47 - 12√2.
    shows("Point(1, sqrt(2)).distance(Point(4, 6))", "√(47 - 12√2)");
}

/// `/` between two polynomials divides out whole, as the guide says, and one that leaves a remainder is refused with
/// the way to keep the fraction, .div, and the way to get the quotient and remainder, .dividedBy.
#[test]
fn a_division_of_polynomials_with_a_remainder_points_to_div() {
    refuses(r#"(P("x") + 4) / (P("x") + 3)"#, &["nonzero remainder 1", ".div", r#"P("x").div(P("x") - 2)"#, ".dividedBy"]);
    refuses(r#"P("x") / (P("x") - 2)"#, &["nonzero remainder 2", ".div"]);
    // The example it gives is the fraction it says it is.
    states(r#"P("x").div(P("x") - 2)"#, r"\frac{x}{x - 2}");
    // Where nothing is left over, / divides out whole.
    states(r#"(P("x") ^ 2 - 4) / (P("x") - 2)"#, "x + 2");
}

//! A standard the kit has not seen is checked with the language as it is: each problem here is worked out with the
//! general functions (map, filter, sum, prod, PI, exact fractions, Data, Matrix, Equation, solve) and no function
//! made for it. Curved shapes, compound interest and two-way tables are three kinds of problem from three standards.
use math_engine_dsl::eval::values_equal;
use math_engine_dsl::run;

/// The check gives the same value as the answer, written another way.
fn same(src: &str, answer: &str) {
    let got = run(src, None, None).unwrap_or_else(|e| panic!("{src}: {e}")).value;
    let want = run(answer, None, None).unwrap_or_else(|e| panic!("{answer}: {e}")).value;
    assert!(values_equal(&got, &want).unwrap_or(false), "{src} gave {got:?}, and the answer is {want:?}");
}

/// The check gives the value as the key prints it.
fn prints(src: &str, key: &str) {
    let got = run(src, None, None).unwrap_or_else(|e| panic!("{src}: {e}")).value;
    assert_eq!(got.format_as(None).unwrap(), key, "{src}");
}

#[test]
fn curved_shapes_are_worked_out_exactly_in_pi() {
    // A cylinder of radius 3 and height 5: its volume and its surface.
    prints("let r = 3\nlet h = 5\nPI * r ^ 2 * h", "45π");
    prints("let r = 3\nlet h = 5\n2 * PI * r ^ 2 + 2 * PI * r * h", "48π");
    // A cone and a sphere take a fraction of it.
    prints("F(1, 3) * PI * 3 ^ 2 * 4", "12π");
    prints("F(4, 3) * PI * 3 ^ 3", "36π");
    // An arc of 60 degrees on a circle of radius 6, and a sector of it.
    prints("2 * PI * 6 * F(60, 360)", "2π");
    prints("PI * 6 ^ 2 * F(60, 360)", "6π");
    // Three cylinders of height 2 together, each worked out the same way.
    prints(r#"sum(map([1, 2, 3], "r", PI * r ^ 2 * 2))"#, "28π");
    // Rounded where the problem asks for a decimal, and the radius found back from the area.
    same("rounded(PI * 4 ^ 2, 0.01)", "F(5027, 100)");
    same(r#"let inside = 49 * PI
sqrt(inside / PI)"#, "7");
}

#[test]
fn compound_interest_is_a_product_of_growth_factors() {
    // $1000 at 5% a year for 3 years, and the interest it earns.
    same("1000 * (1 + F(5, 100)) ^ 3", "F(9261, 8)");
    same("1000 * (1 + F(5, 100)) ^ 3 - 1000", "F(1261, 8)");
    // The same year by year, and with a different rate each year.
    same(r#"1000 * prod(map([1, 2, 3], "year", 1 + F(5, 100)))"#, "F(9261, 8)");
    same(r#"1000 * prod(map([F(2, 100), F(3, 100), F(5, 100)], "rate", 1 + rate))"#, "F(110313, 100)");
    // 6% a year compounded monthly, to the cent.
    same("rounded(1000 * (1 + F(6, 100) / 12) ^ 12, 0.01)", "F(106168, 100)");
    // The first whole year the money reaches $1500.
    same(r#"min(filter([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], "n", 1000 * (1 + F(5, 100)) ^ n >= 1500))"#, "9");
    // The rate that doubles $1000 in one year, from the equation.
    same(r#"Equation(P("1000 * (1 + r)"), 2000).solvedFor("r").right"#, "1");
}

#[test]
fn a_two_way_table_gives_its_relative_frequencies() {
    // Rows: grade 7, grade 8. Columns: likes soccer, does not.
    let table = "let t = [[12, 8], [18, 12]]\nlet total = sum(map(t, \"row\", sum(row)))\n";
    same(&format!("{table}total"), "50");
    // Joint, marginal and conditional relative frequencies.
    same(&format!("{table}t[0][0] / total"), "F(6, 25)");
    same(&format!("{table}sum(t[0]) / total"), "F(2, 5)");
    same(&format!("{table}(t[0][0] + t[1][0]) / total"), "F(3, 5)");
    same(&format!("{table}t[0][0] / sum(t[0])"), "F(3, 5)");
    same(&format!("{table}map(t, \"row\", row[0] / sum(row))"), "[F(3, 5), F(3, 5)]");
    // Liking soccer does not depend on the grade: the joint frequency is the product of the two marginals, and the
    // table's determinant is 0.
    same(&format!("{table}t[0][0] / total == (sum(t[0]) / total) * ((t[0][0] + t[1][0]) / total)"), "1 == 1");
    same("Matrix([[12, 8], [18, 12]]).det()", "0");
    // A cell left out, found from the total.
    same(r#"Equation(P("12 + x + 18 + 12"), 50).solvedFor("x").right"#, "8");
    // Answers to a survey, each a number for its choice: how often each one was given.
    same("Data([1, 2, 1, 1, 3, 2, 1, 2]).relativeFrequency(1)", "F(1, 2)");
    same("Data([1, 2, 1, 1, 3, 2, 1, 2]).frequency(2)", "3");
}

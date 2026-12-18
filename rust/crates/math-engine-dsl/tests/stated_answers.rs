//! A stated answer is read for what it says, in any usual writing of it, and it is held to a finished form: the key
//! prints what the pack states, so a writing with something left to do in it is refused. Each pair here is a writing
//! the JavaScript checker took or refused, and the math engine now reads the same way.
use math_engine_core::{text::same_text, Complex, ShowAs, Value};
use math_engine_dsl::run;

fn value(check: &str) -> Value {
    run(check, None, None).unwrap_or_else(|e| panic!("{check}: {e}")).value
}

/// Every right writing is taken and every wrong or unfinished one refused.
#[track_caller]
fn states(check: &str, right: &[&str], refused: &[&str]) {
    let v = value(check);
    for s in right {
        assert!(v.matches_answer(s, Some(ShowAs::Math), None).unwrap_or(false), "{check}: refused {s}");
    }
    for s in refused {
        assert!(!v.matches_answer(s, Some(ShowAs::Math), None).unwrap_or(false), "{check}: took {s}");
    }
}

#[test]
fn a_fraction_is_one_whatever_its_command_and_a_bracket_stands_under_a_slash() {
    states("9 * PI / 2", &[r"\dfrac{9 \pi}{2}", r"\tfrac{9\pi}{2}", r"\frac{9\pi}{2}"], &[r"\dfrac{18\pi}{4}", r"\dfrac{9}{2}"]);
    states("10 / (PI * 2)", &[r"\dfrac{5}{\pi}", "5/π"], &[r"\dfrac{10}{2\pi}", r"\tfrac{5}{2\pi}"]);
    states("1 / (PI + 1)", &["1/(π + 1)", "1/(1 + π)", r"1/(\pi + 1)", r"\frac{1}{\pi + 1}"], &["1/π + 1", "1/(π + 2)", "2/(2π + 2)", "1/(π + 1)^2"]);
    states("2 / (PI + 3)", &["2/(π + 3)"], &["4/(2π + 6)", "2/π + 3"]);
}

#[test]
fn a_root_has_nothing_whole_and_no_number_below_left_under_it() {
    states("PI * sqrt(3)", &[r"\pi\sqrt{3}", r"\sqrt{3}\pi"], &[r"\sqrt{3\pi^2}", r"1\pi\sqrt{3}"]);
    states("sqrt(2) / 2", &[r"\frac{\sqrt{2}}{2}"], &[r"\sqrt{\frac{1}{2}}", r"\sqrt{0.5}"]);
    states("sqrt(3) / 2", &[r"\frac{\sqrt{3}}{2}"], &[r"\sqrt{\frac{3}{4}}"]);
    states("2 * sqrt(PI)", &[r"2\sqrt{\pi}"], &[r"\sqrt{4\pi}"]);
    // Half a π left under the root, or a root to a power below its own, is finished.
    states("sqrt(50 / PI)", &[r"5\sqrt{\frac{2}{\pi}}", r"\frac{5\sqrt{2}}{\sqrt{\pi}}"], &[r"\sqrt{\frac{50}{\pi}}"]);
    states("root(4, 3)", &[r"\sqrt[3]{4}"], &[r"\sqrt[6]{16}"]);
    // As before: a whole number under a root has nothing left to take out, and its index is the lowest.
    states("2 * sqrt(2)", &[r"2\sqrt{2}"], &[r"\sqrt{8}"]);
}

#[test]
fn no_one_is_written_in_front_of_i_and_no_part_is_zero() {
    states("Complex(3, 2) * Complex(1, -1)", &["5 - i", "-i + 5"], &["5 - 1i", "5 + 1i", "5 - 1 i"]);
    states("I ^ 23", &["-i", "- i"], &["-1i", "-1 i"]);
    states("Complex(0, 2)", &["2i"], &["0 + 2i", "2i + 0"]);
    states("Complex(1, 2) / 2", &[r"\frac{1}{2} + i"], &[r"\frac{1}{2} + 1i"]);
    assert!(Complex::written_out("3 + 4i") && Complex::written_out("1 + 10i") && Complex::written_out("i"));
    assert!(!Complex::written_out("1i") && !Complex::written_out("3 + 0i"));
}

#[test]
fn every_solution_says_its_letter_is_whole_in_words_or_signs() {
    let both = r"\frac{\pi}{6} + 2\pi k, \frac{5\pi}{6} + 2\pi k";
    let right: Vec<String> = [
        r" \text{ for any integer } k",
        r", \text{where k is a whole number}",
        r", \text{ for all integers } k.",
        r", k \in \mathbb{Z}",
        r" \quad k \in \mathbb{Z}",
        ", k ∈ ℤ",
        r", \text{ where } k \in \mathbb{Z}",
    ]
    .iter()
    .map(|tail| format!("{both}{tail}"))
    .collect();
    let right: Vec<&str> = right.iter().map(String::as_str).collect();
    states(
        "asin.all(1 / 2)",
        &right,
        &[r"\frac{\pi}{6} + 2\pi k \text{ for any integer } k", r"\frac{\pi}{6} + 2\pi k, \frac{5\pi}{6} + 2\pi k \text{ for any number } k"],
    );
}

#[test]
fn every_solution_is_written_out_and_may_be_factored() {
    states(
        "asin.all(1 / 2)",
        &[r"\frac{\pi + 12\pi k}{6}, \frac{5\pi + 12\pi k}{6}", r"\frac{13\pi}{6} + 2\pi k, \frac{5\pi}{6} + 2\pi k"],
        &[r"\frac{2\pi}{12} + 2\pi k, \frac{5\pi}{6} + 2\pi k", r"\frac{\pi}{6} + 2\pi k, \frac{10\pi}{12} + 2\pi k", r"\frac{\pi}{6} + -2\pi k, \frac{5\pi}{6} + 2\pi k"],
    );
    states("asin.all(0)", &[r"\pi k", r"k\pi", r"x = n\pi"], &[r"0 + \pi k", r"1\pi k", r"\pi k + 0"]);
    states("acos.all(0)", &[r"\frac{\pi}{2} + \pi k", r"\frac{(2k + 1)\pi}{2}", r"\pm \frac{\pi}{2} + 2\pi k"], &[r"\frac{(4k + 2)\pi}{4}"]);
}

#[test]
fn a_polynomial_has_no_doubled_sign_no_bracket_left_to_take_away_and_no_one_in_front() {
    states(
        "P(6, -5)",
        &["6x - 5", "-5 + 6x", r"-5 + 6x"],
        &["6x + -5", "6x + (-5)", "-(5 - 6x)", "6x - -5 - 10", "--6x - 5", "1x \\cdot 6 - 5", "6x \\cdot 1 - 5", "1 \\cdot 6x - 5"],
    );
    states(r#"P("x") / 2"#, &[r"\frac{x}{2}", r"\frac{1}{2}x", "x/2"], &[r"\frac{1x}{2}", r"\frac{2x}{4}"]);
    states(
        r#"8 * P("x") ^ 3 - P("x") * P("y")"#,
        &["8x^3 - xy", "-xy + 8x^3"],
        &["8x^3 + -xy", "8x^3 + (-xy)", "8x^3 - 1xy"],
    );
    states(r#"-(P("x") + 1) / 2"#, &[r"-\frac{x + 1}{2}", r"-\frac{1}{2}x - \frac{1}{2}"], &[r"3 + \frac{-x - 1}{2} - 3"]);
    states("P(1, 0)", &["x"], &["1x", "1 \\cdot x"]);
}

#[test]
fn no_root_of_a_number_is_left_below_the_line() {
    states(
        r#"P("x") / (P("y") * sqrt(2))"#,
        &[r"\frac{\sqrt{2}x}{2y}", r"\frac{x\sqrt{2}}{2y}"],
        &[r"\frac{x}{\sqrt{2}y}", r"\frac{2\sqrt{2}x}{4y}", r"\frac{\sqrt{2}x}{y}"],
    );
    states(r#"P("x") / (P("y") * sqrt(3))"#, &[r"\frac{\sqrt{3}x}{3y}"], &[r"\frac{x}{y\sqrt{3}}"]);
}

#[test]
fn a_time_of_day_is_text_however_its_half_of_the_day_is_written() {
    for stated in ["7:45 A.M.", "7:45 AM", "7:45am", "7:45 a. m.", "7:45 A.m."] {
        assert!(same_text(stated, "7:45 a.m."), "{stated}");
        assert!(same_text(stated, "7:45 AM"), "{stated}");
    }
    for stated in ["7:45 P.M.", "7:54 A.M.", "7:45"] {
        assert!(!same_text(stated, "7:45 a.m."), "{stated}");
    }
    // Capitals still count where they are the meaning.
    assert!(!same_text("ML", "mL") && !same_text("A", "a"));
}

#[test]
fn a_number_said_in_words_has_its_and_and_its_hyphens_either_way() {
    states_text("words(325)", &["Three hundred and twenty five", "three hundred twenty five", "three hundred twenty-five."], &["three hundred fifty-two", "325", "three hundred and five and twenty"]);
    states_text("words(2305)", &["two thousand three hundred and five", "Two thousand three hundred five"], &["two thousand three hundred fifty", "two thousand and three hundred and five and"]);
    states_text(r#"words(16, "es")"#, &["dieciséis", "dieciseis"], &["diecisiete"]);
    // Below one the "and" is the point, and counts: three and forty-five hundredths is not three forty-five hundredths.
    states_text(r#"words("3.45")"#, &["three and forty five hundredths"], &["three forty-five hundredths", "three hundred forty-five"]);
    // A letter is no number, and keeps its capital.
    assert!(!same_text("Y", "y"));
}

#[track_caller]
fn states_text(check: &str, right: &[&str], refused: &[&str]) {
    let v = value(check);
    for s in right {
        assert!(v.matches_answer(s, None, None).unwrap_or(false), "{check}: refused {s}");
    }
    for s in refused {
        assert!(!v.matches_answer(s, None, None).unwrap_or(false), "{check}: took {s}");
    }
}

#[test]
fn two_bounds_joined_by_and_are_the_inequality_they_say_together() {
    states(
        r#"(P("x") ^ 2 - 4).where("<", 0)"#,
        &["x > -2 and x < 2", r"x > -2 \text{ and } x < 2", "x < 2 and -2 < x", r"x > -2 \land x < 2", r"\{x \mid x > -2 \text{ and } x < 2\}"],
        &["x >= -2 and x <= 2", "x > -2 and x > -5", "x > -2 and x < 3", "x > -2 and y < 2", "x > -2 and x < 2 and x < 5"],
    );
    states(
        r#"(P("x") ^ 2 - 4).where(">=", 0)"#,
        &["x <= -2 or x >= 2", r"(-\infty, -2] \cup [2, \infty)"],
        &["x <= -2 and x >= 2"],
    );
    states(r#"Interval(1, 3, "[)")"#, &["x >= 1 and x < 3", r"x < 3 \text{ and } x \ge 1", "[1, 3)"], &["x > 1 and x < 3", "x >= 1 and x > 3"]);
}

#[test]
fn left_and_right_are_read_before_the_signs() {
    let circle = r#"Equation((P("x") - 3) ^ 2 + P("y") ^ 2, 5 ^ 2)"#;
    states(circle, &[r"\left(x-3\right)^2+y^2=25", r"\left( x - 3 \right)^2 + y^2 = 25", "(x-3)^2+y^2=25"], &[r"\left(x+3\right)^2+y^2=25"]);
    states(r#"(3 * P("x") - 4).where(">=", 1)"#, &[r"\left[\frac{5}{3}, \infty\right)", r"x \ge \frac{5}{3}"], &[r"\left(\frac{5}{3}, \infty\right)"]);
    states(r#"Interval(2, 5, "[)")"#, &[r"\left[2, 5\right)"], &[r"\left(2, 5\right)"]);
}

#[test]
fn a_matrix_cell_is_a_number_in_any_usual_writing_in_lowest_terms() {
    states(
        "Matrix([[2, 2], [3, 4]]).inverse()",
        &[
            r"\begin{bmatrix} 2 & -1 \\ -\frac{3}{2} & 1 \end{bmatrix}",
            r"\begin{pmatrix} 2 & -1 \\ -\dfrac{3}{2} & 1 \end{pmatrix}",
            r"\begin{bmatrix}2&-1\\-1.5&1\end{bmatrix}",
            "[[2, -1], [-3/2, 1]]",
        ],
        &[r"\begin{bmatrix} 2 & -1 \\ \frac{3}{2} & 1 \end{bmatrix}", r"\begin{bmatrix} 2 & -1 \\ -\frac{6}{4} & 1 \end{bmatrix}", r"\begin{bmatrix} 2 & -1 & -\frac{3}{2} & 1 \end{bmatrix}"],
    );
}

#[test]
fn one_item_with_plus_or_minus_is_two_in_a_set() {
    states("asymptotes(1 / P(1, 0, -2))", &[r"x = \pm\sqrt{2}, y = 0", "y = 0, x = ±√2", r"x = -\sqrt{2}, x = \sqrt{2}, y = 0"], &[r"x = \pm\sqrt{3}, y = 0", r"x = \pm\sqrt{2}", r"x = \pm\sqrt{2}, x = \sqrt{2}, y = 0"]);
    states("P(1, -4, 1).roots()", &[r"2 \pm \sqrt{3}", "2 ± √3"], &[r"2 \pm \sqrt{2}"]);
    states("SetOf([Point(1, 2), Point(-1, 2)])", &[r"(\pm 1, 2)"], &[r"(\pm 2, 1)"]);
}

#[test]
fn a_rule_in_pieces_is_stated_on_one_line_with_a_word_or_a_comma() {
    let rule = r#"Piecewise("C(x)", [3 * P("x"), Interval(0, 5, "[]")], [2 * (P("x") - 5) + 15, P("x").where(">", 5)])"#;
    states(
        rule,
        &[
            "2x + 5 if x > 5; 3x otherwise",
            "3x, 0 ≤ x ≤ 5; 2x + 5, x > 5",
            "3x if 0 <= x <= 5; 2x + 5 if x > 5",
            "C(x) = 3x, 0 ≤ x ≤ 5; 2x + 5, otherwise",
            r"C(x) = \begin{cases} 3x & 0 \le x \le 5 \\ 5 + 2x & \text{otherwise} \end{cases}",
        ],
        &[
            "3x otherwise; 2x + 5 otherwise",
            "3x, 0 ≤ x < 5; 2x + 5, x ≥ 5",
            "3x if x > 5; 2x + 5 if 0 <= x <= 5",
            "3x, 0 ≤ x ≤ 5",
            "2x + 15, x > 5; 3x otherwise",
        ],
    );
}

#[test]
fn vertex_form_has_its_terms_in_any_order_whichever_sign_leads() {
    states(
        "P(-2, 6, 1).vertexForm()",
        &[
            r"-2\left(x - \frac{3}{2}\right)^2 + \frac{11}{2}",
            "-2(x - 1.5)^2 + 5.5",
            r"\frac{11}{2} - 2\left(x - \frac{3}{2}\right)^2",
            r"5.5 - 2(x - 1.5)^2",
        ],
        &["-2(x + 1.5)^2 + 5.5", r"\frac{11}{2} + 2\left(x - \frac{3}{2}\right)^2", "-2x^2 + 6x + 1", "(-2)(x - 1.5)^2 + 5.5", "5.5 + (-2)(x - 1.5)^2"],
    );
    states("P(2, -4, 5).vertexForm()", &["2(x - 1)^2 + 3", "3 + 2(x - 1)^2"], &["3 - 2(x - 1)^2", "3 + 2(x + 1)^2", r"1 \cdot 2(x - 1)^2 + 3"]);
    states("P(-1, -4, 0).vertexForm()", &["-(x + 2)^2 + 4", "4 - (x + 2)^2"], &["4 + (x + 2)^2"]);
}

#[test]
fn a_number_after_a_bracket_multiplies_it() {
    states(
        r#"(12 * P("x") ^ 2 * P("y") + 18 * P("x") * P("y") ^ 2).factored()"#,
        &["6xy(2x + 3y)", "(2x + 3y)6xy", "(3y + 2x)6yx", "-6xy(-2x - 3y)"],
        &["(4x + 6y)3xy", "xy(12x + 18y)", "6xy(3x + 2y)", "(2x + 3y)1 \\cdot 6xy"],
    );
    states("P(1, 0, -4).factored()", &["(x + 2)(x - 2)", "(x - 2)(x + 2)", "-(2 - x)(x + 2)"], &["1(x + 2)(x - 2)", "(x + 2)1(x - 2)", "x^2 - 4"]);
}

#[test]
fn an_equation_with_a_letter_below_a_line_is_the_one_it_leaves_when_the_line_is_cleared() {
    let speed = r#"Equation(P("d"), 60 * P("t"))"#;
    states(
        speed,
        &["d/t = 60", r"\frac{d}{t} = 60", "60 = d/t", r"\frac{d}{2t} = 30", "d/t - 60 = 0", r"\frac{d - 60t}{t} = 0", "t = d/60"],
        &["d/t = 6", "t/d = 60", "d/t = 60t", "d/t > 60", "d/t = 60 = d/t", "d/(t - t) = 60", "d/k = 60"],
    );
    // A divisor that is zero wherever the equation holds leaves an equation no number makes true: x^2/x = 0 is not
    // x = 0, nor is (x - 1)/(x - 1) = 0 the same as x = 1.
    states(r#"Equation(P("x"), 0)"#, &["x = 0"], &[r"\frac{x^2}{x} = 0", "x/x = 0"]);
    states(r#"Equation(P("x"), 1)"#, &["x = 1", r"\frac{x}{2} = \frac{1}{2}"], &[r"\frac{(x - 1)^2}{x - 1} = 0", "(x^2 - 1)/(x - 1) = 2"]);
    // Two letters below a line, and a check built with a line of its own, the other way round.
    states(r#"Equation(P("x") * P("y"), 12)"#, &["x = 12/y", "12/x = y", "1/x = y/12"], &["x = 12y", "x/y = 12"]);
    states(r#"Equation(P("d") / P("t"), 60)"#, &["d/t = 60", "d = 60t", "60t = d"], &["d = 6t", "t = 60d"]);
    // An inequality is never cleared of a letter below: 1/x < 2 is not 1 < 2x where x is below zero.
    let below = math_engine_core::Comparison::new(
        math_engine_core::Sparse::read("1").unwrap(),
        "<",
        math_engine_core::Sparse::read("2x").unwrap(),
    )
    .unwrap();
    assert!(below.matches("1 < 2x") && !below.matches("1/x < 2") && !below.matches("1/x > 2"));
}

#[test]
fn a_term_before_or_after_the_nth_is_a_letter_of_its_own() {
    let rule = r#"[Equation(P("a_1"), 3), Equation(P("a_n"), P("a_{n-1}") + 4)]"#;
    states(rule, &["a_1 = 3, a_n = a_{n-1} + 4", "a_{1} = 3, a_n = a_{n - 1} + 4", "a_1 = 3, a_n - a_{n-1} = 4"], &[
        "a_1 = 3, a_n = a_{n-1} + 3",
        "a_n = a_{n - 1} + 4, a_{1} = 3",
        "a_1 = 3, a_n = a_{n+1} + 4",
        "a_1 = 3, a_n = a_{n-2} + 4",
        "a_1 = 3, a_n = a_n - 1 + 4",
    ]);
    states(r#"P("a_{n-1}") + 4"#, &["a_{n-1} + 4", "4 + a_{n - 1}"], &["a_{n+1} + 4", "a_n - 1 + 4", "a_{n-1} + 5"]);
    // Two terms back and one ahead are letters too, and the key writes each in braces.
    let fib = value(r#"Equation(P("a_{n+1}"), P("a_n") + P("a_{n-1}"))"#);
    assert_eq!(fib.format_latex(None).unwrap(), "a_{n+1} = a_n + a_{n-1}");
    states(r#"Equation(P("F_n"), P("F_{n-1}") + P("F_{n-2}"))"#, &["F_n = F_{n-1} + F_{n-2}", "F_n = F_{n-2} + F_{n-1}"], &["F_n = F_{n-1} + F_{n-1}", "F_n = F_{n+1} + F_{n-2}"]);
    states(r#"Equation(P("a_{10}"), 39)"#, &["a_{10} = 39"], &["a_1 = 39", "a_{11} = 39"]);
    // Such a letter travels as it is written, and comes back the same letter.
    let v = value(r#"P("a_{n-1}") * P("a_{12}") + P("a_n")"#);
    let encoded = serde_json::to_string(&v).unwrap();
    assert!(encoded.contains("a_{n-1}") && !encoded.chars().any(|c| c as u32 >= 0xf0000), "{encoded}");
    assert_eq!(serde_json::from_str::<Value>(&encoded).unwrap(), v);
}

#[test]
fn a_fraction_in_pi_loses_what_its_top_and_bottom_share() {
    // π² − 1 over π + 1 is π − 1: the key prints it so, and that writing, not the fraction left to cancel, is taken.
    let printed = value("(PI ^ 2 - 1) / (PI + 1)").format_latex(None).unwrap();
    assert_eq!(printed, r"\pi - 1");
    states("(PI ^ 2 - 1) / (PI + 1)", &[r"\pi - 1", "π − 1", r"-1 + \pi"], &[r"\frac{\pi^2 - 1}{\pi + 1}", r"\frac{-1 + \pi^{2}}{1 + \pi}", r"\pi + 1"]);
    states("(PI ^ 2 + 2 * PI + 1) / (PI ^ 2 - 1)", &[r"\frac{\pi + 1}{\pi - 1}", r"\frac{1 + \pi}{-1 + \pi}"], &[r"\frac{\pi^2 + 2\pi + 1}{\pi^2 - 1}", r"\frac{\pi - 1}{\pi + 1}"]);
    states("(E ^ 2 - 1) / (E - 1)", &["e + 1"], &[r"\frac{e^2 - 1}{e - 1}"]);
    // Nothing shared, nothing goes: 1/(π + 1) stays, in either order, and a sum of two such is put over one line.
    states("1 / (PI + 1)", &["1/(π + 1)", r"\frac{1}{1 + \pi}"], &[r"\frac{\pi - 1}{\pi^2 - 1}"]);
    states("1 / (PI + 1) + 1 / (PI - 1)", &[r"\frac{2\pi}{\pi^2 - 1}"], &[r"\frac{2\pi + 2}{\pi^2 + \pi - \pi - 1}"]);
    assert!(value("1 / (PI + 1) + 1 / (PI - 1)").format_latex(None).unwrap().starts_with(r"\frac{2\pi}{"));
}

#[test]
fn words_set_in_latex_are_read_as_the_words() {
    states(r#"(P("x") ^ 2 + 1).where(">", 0)"#, &[r"\text{all real numbers}", "all real numbers", r"\text{All real numbers}", r"\mathbb{R}"], &[r"\text{no solution}", r"\text{all real numbers except 0}"]);
    states(r#"(P("x") ^ 2 + 1).where("<", 0)"#, &[r"\text{no solution}", "no solution", r"\text{No solution.}", r"\emptyset"], &[r"\text{all real numbers}", r"\textbf{no solution}", r"\mathrm{no solution}"]);
    states(r#"(P("x") ^ 2 - 4).where("<", 0)"#, &["-2 < x < 2"], &[r"\text{all real numbers}", r"\text{no solution}"]);
    states("asin.all(2)", &[r"\text{no solution}", "no solution", r"\text{sin solución}"], &[r"\text{all real numbers}"]);
    states(r#"Interval("-inf", "inf")"#, &[r"\text{all real numbers}", "all real numbers"], &[r"\text{no solution}", r"\mathrm{all real numbers}"]);
}

#[test]
fn groups_with_names_are_named_with_or_without_a_colon_and_in_brackets() {
    let sorted = r#"Groups(record("primes", [2, 3, 5], "composites", [4, 6]))"#;
    states(
        sorted,
        &["primes: 2, 3, 5; composites: 4, 6", "composites 6, 4; primes 5, 3, 2", "Primes (2, 3, 5); Composites (4, 6)", "primes = [5, 3, 2]; composites = {4, 6}", r"primes \{2, 3, 5\}; composites \{4, 6\}"],
        &["primes: 2, 3; composites: 4, 5, 6", "primes: 2, 3, 5", "primes 2, 3, 5; composite 4, 6", "primesx 2, 3, 5; composites 4, 6", "primes (2, 3), 5; composites 4, 6", "composites 2, 3, 5; primes 4, 6"],
    );
    states("Groups([[1, 4, 7], [2, 5, 8], [3, 6, 9]])", &["1, 4, 7; 2, 5, 8; 3, 6, 9", "{3, 6, 9}, {7, 4, 1}, {2, 5, 8}", "(1, 4, 7); [2, 5, 8]; 3, 6, 9"], &["1, 4; 2, 5, 8; 3, 6, 9, 7"]);
    // Points in a group keep their brackets: (1, 2), (3, 4) is two points, and not one pair of brackets round it all.
    states(r#"Groups(record("on", [Point(1, 2), Point(3, 4)], "off", [Point(0, 0)]))"#, &["on: (1, 2), (3, 4); off: (0, 0)", "on (3, 4), (1, 2); off (0, 0)"], &["on: (1, 2); off: (3, 4), (0, 0)"]);
}

#[test]
fn as_says_what_a_form_comes_to_where_it_is_not_the_polynomial() {
    let refused = |check: &str| run(check, None, None).err().unwrap_or_else(|| panic!("{check} was taken")).to_string();
    let m = refused("P(1, 0, -4).as(Product(P(1, 2), P(1, -3)))");
    assert!(m.contains("(x + 2)(x - 3) is not x^2 - 4 written another way: it comes to x^2 - x - 6") && m.contains("Build the form"), "{m}");
    let m = refused(r#"P(6, -5).as(Sum(Product(6, Difference("x", 2)), 8))"#);
    assert!(m.contains("6(x - 2) + 8 is not 6x - 5 written another way: it comes to 6x - 4"), "{m}");
    let m = refused(r#"P(1, 0, -12).as(Product(Sum("x", sqrt(12)), Difference("x", sqrt(3))))"#);
    assert!(m.contains(r"is not x^2 - 12 written another way: it comes to x^2 + \sqrt{3}x - 6"), "{m}");
    // A form of a higher degree that agrees with the polynomial at its first places is still told apart.
    let m = refused(r#"P(1, 0, -2).as(Product(Sum("x", sqrt(2)), Difference("x", sqrt(2)), Sum(Product("x", Sum("x", -1), Sum("x", -2)), 1)))"#);
    assert!(m.contains("it comes to x^5 - 3x^4 + 7x^2 - 4x - 2"), "{m}");
    // A form with the same value that leaves a number out says which.
    let m = refused("P(1, 1).as(Quotient(P(1, 0, -1), P(1, -1)))");
    assert!(m.contains("it comes to x + 1 where x - 1 is not 0, and has no value where it is"), "{m}");
    // A form given as text is no form: it has the same value, or it comes to another, and the builders are named.
    let m = refused(r#"P(6, -5).as("6(x - 2) + 7")"#);
    assert!(m.contains(r#""6(x - 2) + 7" is text, and it has the same value as 6x - 5"#) && m.contains("Sum(Product(6, Difference(\"x\", 2)), 7)"), "{m}");
    let m = refused(r#"P(6, -5).as("6(x - 2) + 8")"#);
    assert!(m.contains("it is not 6x - 5 written another way: it comes to 6x - 4") && m.contains("as takes a form built with Sum, Product"), "{m}");
    // With i in it, a form in one letter is set beside the polynomial by its value at a whole number.
    let form = math_engine_core::Structured::Expression {
        notation: math_engine_core::Expression {
            text: "(x - (-3 + 2i))(x - (3 - 2i))".into(),
            latex: String::new(),
            precedence: 2,
            total: None,
            digits: None,
        },
    }
    .value();
    let m = math_engine_core::expression::form_refused(&value("P(1, 6, 13)"), &form);
    assert!(m.contains("at x = 0 it comes to -5 + 12i, and x^2 + 6x + 13 to 13"), "{m}");
}

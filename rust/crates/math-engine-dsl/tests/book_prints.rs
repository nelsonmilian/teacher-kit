//! The key is printed as a book writes it: finished, with nothing that reads as work left, and the writing a student
//! types the other way is still taken. Each rule is tried on more than one value.
use math_engine_dsl::run;

fn written(check: &str) -> String {
    let value = run(check, None, None).unwrap_or_else(|e| panic!("{check}: {e}")).value;
    value.to_latex(None).unwrap_or_else(|| value.to_string())
}

fn takes(check: &str, stated: &str) -> bool {
    run(check, None, None).unwrap().value.matches_answer(stated, None, None).unwrap_or(false)
}

/// The check prints as the book does, that print is its own key, and each other writing is taken too.
fn prints(check: &str, book: &str, also: &[&str]) {
    assert_eq!(written(check), book, "{check}");
    for stated in std::iter::once(&book).chain(also) {
        assert!(takes(check, stated), "{check} does not take {stated}");
    }
}

#[test]
fn a_sign_after_another_sign_takes_brackets() {
    prints(r#"Sum("x", -1)"#, "x + (-1)", &["x + -1"]);
    prints("Difference(8, -3)", "8 - (-3)", &["8 - -3"]);
    prints("Sum(8, -3)", "8 + (-3)", &[]);
    prints(r#"Difference("x", Complex(-3, 2))"#, "x - (-3 + 2i)", &[]);
    prints("Product(3, -4)", r"3 \times (-4)", &[]);
    // A sign that opens the whole is written as it is.
    prints(r#"Sum(-1, "x")"#, "-1 + x", &[]);
    prints("Power(-2, 2)", "(-2)^{2}", &[]);
    // A factored form with complex roots in it says where they go, and is taken as a book writes it out.
    let complex = "let root1 = Complex(-3, 2)\nP(1, 6, 13).as(Product(Difference(\"x\", root1), Difference(\"x\", root1.conj())))";
    prints(complex, "(x - (-3 + 2i))(x - (-3 - 2i))", &["(x + 3 + 2i)(x + 3 - 2i)"]);
    assert!(!takes(complex, "(x - 3 - 2i)(x - 3 + 2i)"));
    // -3 + 2i after a minus with no brackets is another number: x + 3 + 2i, and not x + 3 - 2i.
    assert!(!takes(r#"Difference("x", Complex(-3, 2))"#, "x - -3 + 2i"));
}

#[test]
fn a_number_or_a_letter_stands_beside_a_bracket_it_multiplies() {
    prints("Product(P(3), P(1, 2))", "3(x + 2)", &["(3)(x + 2)"]);
    prints(r#"Product(PI, P("x") ^ 2)"#, r"\pi x^{2}", &[r"(\pi) \times (x^{2})"]);
    prints(r#"Sum(Product("x", Sum("x", -1), Sum("x", -2)), 1)"#, "x(x + (-1))(x + (-2)) + 1", &[r"x \times (x + (-1))(x + (-2)) + 1"]);
    prints(
        r#"P(2, 0, -6).as(Product(2, Sum("x", sqrt(3)), Difference("x", sqrt(3))))"#,
        r"2(x + \sqrt{3})(x - \sqrt{3})",
        &[],
    );
}

#[test]
fn the_sign_of_an_angle_below_zero_comes_out() {
    prints(r#"let x=P("x"); sin(-x)"#, r"-\sin x", &[r"\sin(-x)"]);
    prints(r#"let x=P("x"); cos(-x)"#, r"\cos x", &[r"\cos(-x)"]);
    prints(r#"let x=P("x"); tan(-2*x)"#, r"-\tan(2x)", &[r"\tan(-2x)"]);
    prints(r#"let x=P("x"); sin(-2*x)"#, r"-\sin(2x)", &[r"\sin(-2x)"]);
    // In a product the sign goes in front of it.
    prints(r#"let x=P("x"); 3*sin(-x)"#, r"-3\sin x", &[r"3\sin(-x)"]);
    prints(r#"let x=P("x"); x*sin(-x)"#, r"-x\sin x", &[]);
}

#[test]
fn a_whole_power_of_a_sine_goes_on_its_name() {
    prints(r#"let x=P("x"); sin(x)^3"#, r"\sin^{3} x", &[r"(\sin x)^{3}", r"\sin^3 x", r"(\sin x)^3"]);
    prints(r#"let x=P("x"); sin(2*x)^2"#, r"\sin^{2}(2x)", &[r"(\sin 2x)^2"]);
    prints(r#"let x=P("x"); sin(-x)^3"#, r"-\sin^{3} x", &[]);
    prints(r#"let x=P("x"); cos(-x)^2"#, r"\cos^{2} x", &[]);
    // A letter after it is set off, so the angle does not run into it.
    prints(r#"let x=P("x"); sin(x)^2*x"#, r"\sin^{2} x\cdot x", &[r"x\sin^2 x"]);
    // A writing kept for its domain is taken in either way of writing the power.
    prints(r#"let x=P("x"); sec(x)^2 - tan(x)^2"#, r"\sec^{2} x - \tan^{2} x", &[r"(\sec x)^2 - (\tan x)^2", r"\sec^2 x - \tan^2 x"]);
    prints(r#"let x=P("x"); (1 - cos(x)^2)/sin(x)"#, r"\frac{1 - \cos^{2} x}{\sin x}", &[r"\frac{1 - (\cos x)^{2}}{\sin x}", r"\frac{1 - \cos^2 x}{\sin x}"]);
    // Only the brackets and braces may differ from such a key: a mark for times, or a fraction for its value, may not.
    assert!(!takes(r#"let x=P("x"); sin(x)*cot(x)"#, r"\sin x \cot x"));
    assert!(!takes(r#"let n=P("n"); pow(2, n + 1) / pow(2, n)"#, r"\frac{4}{2}"));
    // The power of the angle is another thing.
    assert!(!takes(r#"let x=P("x"); sin(x)^3"#, r"\sin x^3"));
    // An antiderivative found by reduction writes its powers the same way.
    let reduced = written(r#"let x=P("x"); (sin(x)^4).integral()"#);
    assert!(reduced.contains(r"\sin^{3} x") && !reduced.contains(r"(\sin x)^"), "{reduced}");
}

#[test]
fn a_function_that_reads_unfinished_is_written_finished() {
    // A number beside a fraction reads as a mixed number.
    prints(r#"let x=P("x"); (3*root(x) + 5*x).derivative()"#, r"\frac{10\sqrt{x} + 3}{2\sqrt{x}}", &[r"3\frac{1}{2\sqrt{x}} + 5", r"\frac{3}{2\sqrt{x}} + 5"]);
    // A fraction inside a fraction.
    prints(r#"let x=P("x"); PI/2/root(x)"#, r"\frac{\pi}{2\sqrt{x}}", &[r"\frac{\frac{\pi}{2}}{\sqrt{x}}"]);
    // A power of a power.
    prints(r#"let x=P("x"); exp(x)^2"#, r"e^{2x}", &[r"(e^{x})^{2}"]);
    // A log of a product with e in it.
    prints(r#"let x=P("x"); ln(x*exp(1))"#, r"\ln x + 1", &[r"\ln(ex)"]);
    // An antiderivative with a power of a fraction in it.
    prints(r#"let x=P("x"); (x^(3/2)).integral()"#, r"\frac{2}{5}x^2\sqrt{x} + C", &[r"\frac{x^{\frac{5}{2}}}{\frac{5}{2}} + C", r"\frac{2}{5}x^{\frac{5}{2}} + C"]);
    // A log in another base beside a number is no mixed number, and is left as it was built.
    assert_eq!(written(r#"let x=P("x"); log(x, 2) * 3 + 1"#), r"3\log_{2}(x) + 1");
}

#[test]
fn a_sum_of_numbers_opens_with_its_highest_power_and_no_minus() {
    prints("PI^3 - 4*PI", r"\pi^{3} - 4\pi", &[r"-4\pi + \pi^{3}"]);
    prints("PI^2 + PI", r"\pi^{2} + \pi", &[r"\pi + \pi^{2}"]);
    prints("sqrt(PI^2 + 9)", r"\sqrt{\pi^{2} + 9}", &[r"\sqrt{9 + \pi^2}"]);
    prints("3 - PI^2", r"3 - \pi^{2}", &[r"-\pi^{2} + 3"]);
    prints("E - 1", "e - 1", &["-1 + e"]);
    prints("E * 2 - 3", "2e - 3", &["-3 + 2e"]);
    prints("ln(5) * 25 / 32 - ln(2) * 23 / 16", r"\frac{25\ln 5}{32} - \frac{23\ln 2}{16}", &[r"-\frac{23\ln 2}{16} + \frac{25\ln 5}{32}"]);
    // The real part of a complex number stays before the imaginary.
    prints("Complex(PI, 2) * I", r"-2 + \pi i", &[r"\pi i - 2"]);
}

#[test]
fn logs_that_share_a_number_keep_it_in_front_of_a_fraction() {
    prints("5*ln(5/2)", r"5\ln(\frac{5}{2})", &[r"\ln(\frac{3125}{32})", r"5\ln\left(\frac{5}{2}\right)"]);
    prints("2*ln(2/3)", r"2\ln(\frac{2}{3})", &[r"\ln(\frac{4}{9})"]);
    // Where there is no fraction it is one log, and one below zero is written as it is.
    prints("ln(8)", r"\ln 8", &[r"3\ln 2"]);
    prints("ln(2) + ln(3) * 2", r"\ln 18", &[]);
    prints("ln(2/3)", r"\ln(\frac{2}{3})", &[]);
    prints("ln(1/8)", r"-3\ln 2", &[r"-\ln 8"]);
}

#[test]
fn what_a_division_leaves_is_written_over_the_divisor_in_whole_numbers() {
    prints(
        "P(1,0,0,0).dividedBy(P(2,1))",
        r"\frac{1}{2}x^{2} - \frac{1}{4}x + \frac{1}{8} - \frac{1}{16x + 8}",
        &[r"\frac{1}{2}x^{2} - \frac{1}{4}x + \frac{1}{8} - \frac{\frac{1}{8}}{2x + 1}"],
    );
    prints("P(1, 0, 0, 1).dividedBy(P(3, 1))", r"\frac{1}{3}x^{2} - \frac{1}{9}x + \frac{1}{27} + \frac{26}{81x + 27}", &[]);
    prints("P(1, 0, 2, -1, 4).dividedBy(P(1, 0, 1))", r"x^{2} + 1 - \frac{x - 3}{x^{2} + 1}", &[]);
    prints("P(2, 3, -1).dividedBy(P(2, -1))", r"x + 2 + \frac{1}{2x - 1}", &[]);
}

#[test]
fn delta_stands_before_the_letter_it_goes_with() {
    prints(r#"let x=P("x"); let d=P("\\Delta"); 2*x*d"#, r"2\Delta x", &[r"2x\Delta"]);
    prints(r#"let t=P("t"); let d=P("\\Delta"); d*t*3"#, r"3\Delta t", &[]);
}

/// A sum of a number and a root, or a number and π, does not open with a minus where its other term is above zero:
/// √2 − 1 and π − 1, as a book writes them. Where the number is above zero it stays first, 1 + √2 and 3 + 2π, and
/// where both are below zero the sum opens with its minus, −1 − √2. Each other order is still taken.
#[test]
fn a_root_or_pi_beside_a_number_does_not_open_with_a_minus() {
    prints("sqrt(2) - 1", r"\sqrt{2} - 1", &[r"-1 + \sqrt{2}"]);
    prints("tan(PI / 8)", r"\sqrt{2} - 1", &[r"-1 + \sqrt{2}"]);
    prints("3 * sqrt(5) - sqrt(2) - 4", r"3\sqrt{5} - 4 - \sqrt{2}", &[r"-4 - \sqrt{2} + 3\sqrt{5}"]);
    prints("1 + sqrt(2)", r"1 + \sqrt{2}", &[r"\sqrt{2} + 1"]);
    prints("-1 - sqrt(2)", r"-1 - \sqrt{2}", &[]);
    prints("PI - 1", r"\pi - 1", &[r"-1 + \pi"]);
    prints("PI / 2 - 3", r"\frac{\pi}{2} - 3", &[]);
    prints("3 + 2 * PI", r"3 + 2\pi", &[r"2\pi + 3"]);
    prints("1 - PI", r"1 - \pi", &[]);
    prints("-1 - PI", r"-1 - \pi", &[]);
}

/// The same holds where the key is a function printed in its finished form: a fraction over a root keeps a top of
/// one term written with a part above zero, (1 − √2)/(2√x), and does not pull out a minus the top has inside it.
#[test]
fn a_finished_function_does_not_pull_out_a_minus_written_inside() {
    prints(r#"(root(P("x")) - root(P("x") * 2)).derivative()"#, r"\frac{1 - \sqrt{2}}{2\sqrt{x}}", &[r"-\frac{\sqrt{2} - 1}{2\sqrt{x}}"]);
    prints(r#"(root(P("x")) * (sqrt(2) - 1)).derivative()"#, r"\frac{\sqrt{2} - 1}{2\sqrt{x}}", &[r"\frac{-1 + \sqrt{2}}{2\sqrt{x}}"]);
    // Where every part is below zero, the top keeps its minus as it was written.
    prints(r#"(-1 - sqrt(2)) / root(P("x"))"#, r"\frac{-1 - \sqrt{2}}{\sqrt{x}}", &[r"-\frac{1 + \sqrt{2}}{\sqrt{x}}"]);
}

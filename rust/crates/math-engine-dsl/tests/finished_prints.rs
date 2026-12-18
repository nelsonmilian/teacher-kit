//! What the engine writes for a function. It writes it as it was built where that is finished. Where something is
//! left to do in it, or the proof's normal form has fewer parts, it writes that form, if that reads back as the same
//! function on the same domain: like terms gathered, numbers multiplied out, a root of a square as a size, and sines
//! over cosines as tangents. Each row here is a writing the JavaScript engine gives for the same check.
use math_engine_dsl::run;

fn written(check: &str) -> String {
    let value = run(check, None, None).unwrap_or_else(|e| panic!("{check}: {e}")).value;
    value.to_latex(None).unwrap_or_else(|| value.to_string())
}

fn states(check: &str, stated: &str) -> bool {
    run(check, None, None).unwrap().value.matches_answer(stated, None, None).unwrap_or(false)
}

/// Each check, what the engine once wrote for it, and what it writes now.
const FINISHED: [(&str, &str, &str); 33] = [
    // Like terms are gathered, and a number over itself goes.
    (r#"let x=P("x"); (x*ln(x) - x).derivative()"#, r"\ln x + 1 - 1", r"\ln x"),
    (r#"let x=P("x"); abs(x) - root(x^2)"#, r"|x| - |x|", "0"),
    (r#"let x=P("x"); root(12*x) + root(27*x)"#, r"2\sqrt{3x} + 3\sqrt{3x}", r"5\sqrt{3x}"),
    (r#"let x=P("x"); (1/(x^2 + 1)).integral()"#, r"\frac{2\arctan(x)}{2} + C", r"\arctan x + C"),
    (r#"let x=P("x"); (3/(x^2 + 1) - 3/x).integral()"#, r"3\frac{2\arctan(x)}{2} - 3\ln|x| + C", r"3\arctan x - 3\ln|x| + C"),
    (r#"let x=P("x"); root(x^2 + 1).derivative()"#, r"2x\frac{1}{2\sqrt{x^{2} + 1}}", r"\frac{x}{\sqrt{x^2 + 1}}"),
    (r#"let x=P("x"); (3*root(x)).derivative()"#, r"3\frac{1}{2\sqrt{x}}", r"\frac{3}{2\sqrt{x}}"),
    (r#"let x=P("x"); (cos(x)/x).derivative()"#, r"\frac{-\sin x\cdot x - \cos x}{x^{2}}", r"-\frac{x\sin x + \cos x}{x^2}"),
    // Powers of one base are one power.
    (r#"let n=P("n"); pow(2, n + 1)/pow(2, n)"#, r"\frac{2^{n + 1}}{2^{n}}", "2"),
    (r#"let n=P("n"); pow(4, n)/pow(2, n)"#, r"\frac{4^{n}}{2^{n}}", r"2^{n}"),
    (r#"let n=P("n"); pow(2, n)*3 - pow(2, n)"#, r"3\cdot (2^{n}) - 2^{n}", r"2^{n + 1}"),
    (r#"let n=P("n"); pow(3, 2*n)"#, r"3^{2n}", r"9^{n}"),
    (r#"let x=P("x"); exp(x)*exp(-x)"#, r"e^{x}e^{-x}", "1"),
    // A root of a square is a size, and a root taken to its index gives up what is under it.
    (r#"let x=P("x"); root((x - 1)^2)"#, r"\sqrt{x^{2} - 2x + 1}", "|x - 1|"),
    (r#"let x=P("x"); root(x^2, 6)"#, r"\sqrt[6]{x^{2}}", r"\sqrt[3]{|x|}"),
    (r#"let x=P("x"); root((x - 1)^2, 6)"#, r"\sqrt[6]{x^{2} - 2x + 1}", r"\sqrt[3]{|x - 1|}"),
    (r#"let x=P("x"); root(sin(x)^2)"#, r"\sqrt{(\sin x)^{2}}", r"|\sin x|"),
    (r#"let x=P("x"); abs(x)^2"#, r"(|x|)^{2}", "x^2"),
    (r#"let x=P("x"); (x^(1/3))^3"#, r"(\sqrt[3]{x})^{3}", "x"),
    (r#"let x=P("x"); abs(-2*x)"#, "|-2x|", "2|x|"),
    (r#"let x=P("x"); abs(-x - 2)"#, "|-x - 2|", "|x + 2|"),
    (r#"let x=P("x"); abs(x - 1)^2"#, r"(|x - 1|)^{2}", "x^2 - 2x + 1"),
    // A power that is a fraction is a root.
    (r#"let x=P("x"); x^(2/3)"#, r"x^{\frac{2}{3}}", r"\sqrt[3]{x^2}"),
    (r#"let x=P("x"); x^(3/2)"#, r"x^{\frac{3}{2}}", r"x\sqrt{x}"),
    (r#"let x=P("x"); x^(-1/2)"#, r"x^{-\frac{1}{2}}", r"\frac{1}{\sqrt{x}}"),
    // Sines over cosines are tangents and their kin, and sin² + cos² is 1.
    (r#"let x=P("x"); sin(x)/cos(x) + cos(x)/sin(x)"#, r"\frac{\sin x}{\cos x} + \frac{\cos x}{\sin x}", r"\sec x\csc x"),
    (r#"let x=P("x"); csc(x)^2 - 1"#, r"(\csc x)^{2} - 1", r"\cot^{2} x"),
    (r#"let x=P("x"); sin(x)^2 + cos(x)^2"#, r"(\sin x)^{2} + (\cos x)^{2}", "1"),
    (r#"let x=P("x"); csc(x)*cos(x)"#, r"\csc x\cdot \cos x", r"\cot x"),
    // Fractions are one fraction, with no root left below where one can go.
    (r#"let x=P("x"); (1/x + 1/root(x)).derivative()"#, r"\frac{-1}{x^2} + \frac{-\frac{1}{2\sqrt{x}}}{(\sqrt{x})^{2}}", r"-\frac{\sqrt{x} + 2}{2x^2}"),
    (r#"let x=P("x"); root(4*x, 3).derivative()"#, r"\frac{4}{3(\sqrt[3]{4x})^{2}}", r"\frac{\sqrt[3]{4}}{3\sqrt[3]{x^2}}"),
    // A number that comes out from under a root comes out, and a fraction stays under it only with π in it.
    (r#"let x=P("x"); root(x/(4*PI))"#, r"\sqrt{\frac{x}{4\pi}}", r"\frac{1}{2}\sqrt{\frac{x}{\pi}}"),
    (r#"let x=P("x"); root((x + 1)/2)"#, r"\sqrt{\frac{x + 1}{2}}", r"\frac{1}{2}\sqrt{2x + 2}"),
];

#[test]
fn a_function_with_something_left_to_do_is_written_finished() {
    for (check, _, expected) in FINISHED {
        assert_eq!(written(check), expected, "{check}");
    }
}

#[test]
fn the_finished_writing_is_the_key_and_one_with_work_left_in_it_is_not() {
    for (check, _, now) in FINISHED {
        assert!(states(check, now), "{check} = {now}");
    }
    // These stay keys. The first six are other finished writings of the same function, a power that is a fraction
    // for a root. The last three have a number beside a fraction, or a sign in every term above one, which neither
    // engine's rule counts as work left.
    let other_writings = [
        r"3^{2n}",
        r"x^{\frac{2}{3}}",
        r"x^{\frac{3}{2}}",
        r"x^{-\frac{1}{2}}",
        "|-2x|",
        "|-x - 2|",
        r"2x\frac{1}{2\sqrt{x^{2} + 1}}",
        r"3\frac{1}{2\sqrt{x}}",
        r"\frac{-\sin x\cdot x - \cos x}{x^{2}}",
    ];
    // Every other writing the engine once gave has work left in it. It took each as the key because it was its own.
    for (check, once, _) in FINISHED {
        assert_eq!(states(check, once), other_writings.contains(&once), "{check}: {once}");
    }
}

#[test]
fn a_writing_that_keeps_the_domain_is_left_as_it_was_built() {
    // Each of these has no value at a place where its shorter form has one: sin x cot x at 0, x/√x at 0, and
    // √(18x⁵y²) where y is 0 and x is below zero. The shorter form is not the same function, so it is not written.
    for (check, expected) in [
        (r#"let x=P("x"); sin(x)*cot(x)"#, r"\sin x\cdot \cot x"),
        (r#"let x=P("x"); tan(x)*cos(x)"#, r"\tan x\cdot \cos x"),
        (r#"let x=P("x"); (1 - cos(x)^2)/sin(x)"#, r"\frac{1 - (\cos x)^{2}}{\sin x}"),
        (r#"let x=P("x"); sec(x)^2 - tan(x)^2"#, r"(\sec x)^{2} - (\tan x)^{2}"),
        (r#"let x=P("x"); x/root(x)"#, r"\frac{x}{\sqrt{x}}"),
        (r#"let x=P("x"); root(x + 1)^2"#, r"(\sqrt{x + 1})^{2}"),
        (r#"let x=P("x"); (root(x) + 1)*(root(x) - 1)"#, r"(\sqrt{x} + 1)(\sqrt{x} - 1)"),
        (r#"let x=P("x"); let y=P("y"); root(18*x^5*y^2)"#, r"\sqrt{18x^5y^2}"),
        (r#"let x=P("x"); let y=P("y"); root(-8*x^2*y)"#, r"\sqrt{-8x^2y}"),
    ] {
        assert_eq!(written(check), expected, "{check}");
        assert!(states(check, expected), "{check} = {expected}");
    }
}

#[test]
fn a_finished_writing_is_left_as_it_was_built() {
    // Nothing is left to do in these, and the normal form has no fewer parts: sin 2x is not written 2 sin x cos x, nor
    // tan x as sin x over cos x.
    for (check, expected) in [
        (r#"let x=P("x"); (x^3*sin(x)).derivative()"#, r"3x^{2}\sin x + x^{3}\cos x"),
        (r#"let x=P("x"); sin(2*x)"#, r"\sin(2x)"),
        (r#"let x=P("x"); tan(x)"#, r"\tan x"),
        (r#"let x=P("x"); ln(x^2 + 1)"#, r"\ln(x^{2} + 1)"),
        (r#"let x=P("x"); exp(2*x)"#, r"e^{2x}"),
        (r#"let x=P("x"); let n=P("n"); x*pow(x, n)"#, r"x\cdot x^{n}"),
        (r#"let x=P("x"); (sin(3*x)^2).derivative()"#, r"6\sin(3x)\cdot \cos(3x)"),
    ] {
        assert_eq!(written(check), expected, "{check}");
    }
}

#[test]
fn a_number_before_a_power_of_a_number_takes_a_dot_and_no_brackets() {
    // Brackets are for a sign after the dot; 4 · 5ⁿ reads as it is.
    assert_eq!(written(r#"let n=P("n"); 4*pow(5, n)"#), r"4\cdot 5^{n}");
    assert_eq!(written(r#"let n=P("n"); 3*pow(2, n - 1)"#), r"3\cdot 2^{n - 1}");
    assert!(states(r#"let n=P("n"); 4*pow(5, n)"#, r"4 \cdot 5^n"));
}

#[test]
fn an_integral_left_as_written_has_a_thin_space_before_dx() {
    assert_eq!(written(r#"Integral(P("x") ^ 3, "x", 0, 3)"#), r"\int_{0}^{3} x^{3}\,dx");
    assert_eq!(written(r#"Integral(P("t") + 1, "t", 1, 2)"#), r"\int_{1}^{2} (t + 1)\,dt");
    // What it writes reads back as the same integral.
    assert!(states(r#"Integral(P("x") ^ 3, "x", 0, 3)"#, r"\int_{0}^{3} x^{3}\,dx"));
}

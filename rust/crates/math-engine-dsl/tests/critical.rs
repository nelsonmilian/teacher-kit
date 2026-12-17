//! Exact critical-point solving, elementary roots, bounded zeros, and global extrema.
use math_engine_dsl::run;
use math_engine_core::Value;

fn eval(src: &str) -> Value {
    run(src, None, None)
        .unwrap_or_else(|e| panic!("{src}: {e}"))
        .value
}

fn answer(src: &str, key: &str) {
    let value = eval(src);
    assert_eq!(value.format_as(None).unwrap(), key, "{src}");
}

fn latex(src: &str, expected: &str) {
    let value = eval(src);
    assert_eq!(value.format_latex(None).unwrap(), expected, "{src}");
}

fn reject(src: &str) {
    let res = run(src, None, None);
    assert!(res.is_err(), "accepted {src}: got {res:?}");
}

fn key_variants(src: &str, yes: &[&str], no: &[&str]) {
    let v = eval(src);
    for s in yes {
        assert!(
            v.matches_answer(s, None, None).unwrap_or(false),
            "{src} should accept {s}, got {v}"
        );
    }
    for s in no {
        assert!(
            !v.matches_answer(s, None, None).unwrap_or(false),
            "{src} accepted {s}, got {v}"
        );
    }
}

#[test]
fn examples_eight_exact_critical_solving_and_extrema() {
    // 457: d/dx (x ln x) = 0 -> x = e^{-1}
    latex(
        r#"let x=P("x"); Equation(x.mul(ln(x)).derivative(), 0).solvedFor("x")"#,
        r"x = e^{-1}",
    );
    key_variants(
        r#"let x=P("x"); Equation(x.mul(ln(x)).derivative(), 0).solvedFor("x")"#,
        &[r"x = e^{-1}", r"x = \frac{1}{e}"],
        &["x = 0.368", "x = e", "x = 0"],
    );
    // Independent check: derivative evaluated at the solved root equals 0.
    answer(
        r#"let x=P("x"); let f=x.mul(ln(x)).derivative(); let s=Equation(f, 0).solvedFor("x").right; f.at(s) == 0"#,
        "true",
    );

    // 460: d/dx (ln(x) / x) = 0 -> x = e
    latex(
        r#"let x=P("x"); Equation(ln(x).div(x).derivative(), 0).solvedFor("x")"#,
        r"x = e",
    );
    answer(
        r#"let x=P("x"); let f=ln(x).div(x).derivative(); let s=Equation(f, 0).solvedFor("x").right; f.at(s) == 0"#,
        "true",
    );

    // 461: d/dx (x sqrt(4 - x)) = 0 -> x = 8/3
    latex(
        r#"let x=P("x"); Equation(x.mul(root(P(4).sub(x))).derivative(), 0).solvedFor("x")"#,
        r"x = \frac{8}{3}",
    );
    answer(
        r#"let x=P("x"); let f=x.mul(root(P(4).sub(x))).derivative(); let s=Equation(f, 0).solvedFor("x").right; f.at(s) == 0"#,
        "true",
    );

    // 462: (d/dx (x^2 ln x)) / x = 0 -> x = e^{-1/2}
    latex(
        r#"let x=P("x"); Equation(x.pow(2).mul(ln(x)).derivative().div(x), 0).solvedFor("x")"#,
        r"x = e^{-\frac{1}{2}}",
    );
    answer(
        r#"let x=P("x"); let f=x.pow(2).mul(ln(x)).derivative().div(x); let s=Equation(f, 0).solvedFor("x").right; f.at(s) == 0"#,
        "true",
    );

    // 464: (d/dx (x^2 e^x)) / e^x roots -> -2, 0
    answer(
        r#"let x=P("x"); x.pow(2).mul(exp(x)).derivative().div(exp(x)).roots()"#,
        "-2, 0",
    );

    // 465: (d/dx (x e^{-x})) / e^{-x} roots -> 1
    answer(
        r#"let x=P("x"); x.mul(exp(x.neg())).derivative().div(exp(x.neg())).roots()"#,
        "1",
    );

    // 569: rounded(zeros(ln(x) - 1, 1, 5)[0], 0.001) -> 1359/500
    answer(
        r#"let x=P("x"); rounded(zeros(ln(x).sub(1), 1, 5)[0], 0.001)"#,
        "1359/500",
    );

    // 571: maximum(x e^{-x}, 0, 5) -> Point(1, 46/125)
    answer(
        r#"let x=P("x"); let top = maximum(x.mul(exp(x.neg())), 0, 5); Point(rounded(top.at, 0.001), rounded(top.value, 0.001))"#,
        "(1, 46/125)",
    );
    key_variants(
        r#"let x=P("x"); let top = maximum(x.mul(exp(x.neg())), 0, 5); Point(rounded(top.at, 0.001), rounded(top.value, 0.001))"#,
        &[r"\left(1, \frac{46}{125}\right)", "(1, 46/125)", "(1, 0.368)"],
        &["(0, 0)", "(1, 0.37)", "(2, 46/125)"],
    );
}

#[test]
fn general_exact_algebraic_patterns_and_negative_domains() {
    // Exponential derivatives without dividing out exp
    answer(
        r#"let x=P("x"); x.pow(2).mul(exp(x)).derivative().roots()"#,
        "-2, 0",
    );
    answer(
        r#"let x=P("x"); x.pow(2).mul(exp(x.pow(2).neg())).derivative().roots()"#,
        "-1, 0, 1",
    );
    answer(
        r#"let x=P("x"); Equation(exp(x).sub(x.mul(2)).derivative(), 0).solvedFor("x").right == ln(2)"#,
        "true",
    );
    // Quadratic in exp(x)
    answer(
        r#"let x=P("x"); solve(exp(x.mul(2)).sub(exp(x).mul(3)).add(2)) == set(0, ln(2))"#,
        "true",
    );
    // Strictly positive exp equation has empty real root set
    answer(r#"let x=P("x"); exp(x).add(1).roots()"#, "∅");

    // Negative variable domains: never assume x > 0
    answer(
        r#"let x=P("x"); solve(ln(x.pow(2))) == set(-1, 1)"#,
        "true",
    );
    answer(
        r#"let x=P("x"); Equation(x.neg().mul(ln(x.neg())).derivative(), 0).solvedFor("x").right == -exp(-1)"#,
        "true",
    );
    answer(
        r#"let x=P("x"); solve(sqrt(x.pow(2)).sub(3)) == set(-3, 3)"#,
        "true",
    );
    // Different variable name
    latex(
        r#"let t=P("t"); Equation(t.mul(ln(t)).derivative(), 0).solvedFor("t")"#,
        r"t = e^{-1}",
    );
    // Higher power times ln(x)
    answer(
        r#"let x=P("x"); Equation(x.pow(3).mul(ln(x)).derivative(), 0).solvedFor("x").right == exp(-1/3)"#,
        "true",
    );
    // Product with ln where one polynomial root violates ln domain
    answer(
        r#"let x=P("x"); solve(x.sub(1).mul(ln(x.sub(2)))) == set(3)"#,
        "true",
    );
    // Square root product with two symmetric critical points
    answer(
        r#"let x=P("x"); x.mul(root(P(9).sub(x.pow(2)))).derivative().roots() == set(-3/sqrt(2), 3/sqrt(2))"#,
        "true",
    );
    // Multiple critical points must be rejected by solvedFor
    reject(r#"let x=P("x"); Equation(x.mul(root(P(9).sub(x.pow(2)))).derivative(), 0).solvedFor("x")"#);
    reject(r#"let x=P("x"); Equation(x.pow(2).mul(exp(x)).derivative().div(exp(x)), 0).solvedFor("x")"#);
}

#[test]
fn zeros_indexing_and_rounding_modes() {
    answer(
        r#"let x=P("x"); round(zeros(ln(x).sub(1), 1, 5)[0], 3)"#,
        "1359/500",
    );
    answer(
        r#"let x=P("x"); let z = zeros(ln(x).sub(1), 1, 5)[0]; rounded(z, 0.001)"#,
        "1359/500",
    );
    answer(
        r#"let x=P("x"); rounded(zeros(ln(x).sub(1), 1, 5), 0.001)"#,
        "1359/500",
    );
    answer(
        r#"let x=P("x"); rounded(zero(ln(x).sub(1), 1, 5), 0.001)"#,
        "1359/500",
    );
    answer(
        r#"let x=P("x"); rounded(zeros(ln(x).sub(1), 1, 5)[0], 0.001, "up")"#,
        "2719/1000",
    );
    answer(
        r#"let x=P("x"); rounded(zeros(x.pow(2).mul(exp(x)).derivative(), -3, 1)[0], 0.01)"#,
        "-2",
    );
    answer(
        r#"let x=P("x"); rounded(zeros(x.pow(2).mul(exp(x)).derivative(), -3, 1)[1], 0.01)"#,
        "0",
    );
    // Irreducible cubic still works via Sturm when indexed before rounding
    answer(
        r#"rounded(zeros(P(1, 0, -3, 1), -3, 3)[0], 0.01)"#,
        "-47/25",
    );
    // Pole at 0 must not produce a fake zero
    answer(r#"let x=P("x"); rounded(zeros(P(1).div(x), -1, 1), 0.01)"#, "");

    // Unrounded zeros or out-of-bounds or invalid intervals must be rejected
    for src in [
        r#"let x=P("x"); zeros(ln(x).sub(1), 1, 5)"#,
        r#"let x=P("x"); zeros(ln(x).sub(1), 1, 5)[0]"#,
        r#"let x=P("x"); rounded(zeros(ln(x).sub(1), 1, 5)[1], 0.001)"#,
        r#"let x=P("x"); rounded(zeros(ln(x).sub(1), 5, 1)[0], 0.001)"#,
        r#"let x=P("x"); rounded(zero(exp(x).add(1), 0, 5), 0.01)"#,
        r#"let x=P("x"); rounded(zeros(exp(x).add(1), 0, 5), 0.01, "bad")"#,
        r#"let x=P("x"); rounded(zeros(sin(x), 0, 5)[0], 0.01)"#,
    ] {
        reject(src);
    }
}

#[test]
fn extrema_check_endpoints_uniqueness_and_domains() {
    // Endpoint minimum vs interior maximum
    answer(
        r#"let x=P("x"); minimum(x.mul(exp(x.neg())), 0, 5).at"#,
        "0",
    );
    answer(
        r#"let x=P("x"); minimum(x.mul(exp(x.neg())), 0, 5).value"#,
        "0",
    );
    answer(
        r#"let x=P("x"); maximum(x.mul(exp(x.neg())), 0, 5).value == exp(-1)"#,
        "true",
    );
    // Interior minimum of x ln(x) on [1/10, 2]
    answer(
        r#"let x=P("x"); minimum(x.mul(ln(x)), 1/10, 2).at == exp(-1)"#,
        "true",
    );
    answer(
        r#"let x=P("x"); minimum(x.mul(ln(x)), 1/10, 2).value == -exp(-1)"#,
        "true",
    );
    // Interior maximum of ln(x)/x on [1, 5]
    answer(
        r#"let x=P("x"); maximum(ln(x).div(x), 1, 5).at == E"#,
        "true",
    );
    answer(
        r#"let x=P("x"); maximum(ln(x).div(x), 1, 5).value == exp(-1)"#,
        "true",
    );
    // Endpoint zero of sqrt(4 - x): continuous on [0, 4], unique max at 8/3, tied min at 0 and 4
    answer(
        r#"let x=P("x"); maximum(x.mul(root(P(4).sub(x))), 0, 4).at"#,
        "8/3",
    );
    answer(
        r#"let x=P("x"); minimum(x.mul(root(P(4).sub(x))), 0, 4).value"#,
        "0",
    );
    reject(r#"let x=P("x"); minimum(x.mul(root(P(4).sub(x))), 0, 4).at"#);

    // Symmetric tie for maximum, unique minimum at 0
    answer(
        r#"let x=P("x"); maximum(x.pow(2).mul(exp(x.pow(2).neg())), -2, 2).value == exp(-1)"#,
        "true",
    );
    reject(r#"let x=P("x"); maximum(x.pow(2).mul(exp(x.pow(2).neg())), -2, 2).at"#);
    answer(
        r#"let x=P("x"); minimum(x.pow(2).mul(exp(x.pow(2).neg())), -2, 2).at"#,
        "0",
    );

    // Constant elementary function: value exists, .at is non-unique
    answer(
        r#"let x=P("x"); maximum(exp(x).mul(exp(x.neg())), 0, 5).value"#,
        "1",
    );
    reject(r#"let x=P("x"); maximum(exp(x).mul(exp(x.neg())), 0, 5).at"#);

    // Interior non-differentiable corner sqrt((x-1)^2) on [0, 2]
    answer(
        r#"let x=P("x"); minimum(sqrt(x.sub(1).pow(2)), 0, 2).at"#,
        "1",
    );
    answer(
        r#"let x=P("x"); minimum(sqrt(x.sub(1).pow(2)), 0, 2).value"#,
        "0",
    );
    answer(
        r#"let x=P("x"); maximum(sqrt(x.sub(1).pow(2)), 0, 2).value"#,
        "1",
    );
    reject(r#"let x=P("x"); maximum(sqrt(x.sub(1).pow(2)), 0, 2).at"#);
}

#[test]
fn adversarial_domain_poles_holes_and_identities_are_guarded() {
    // Holes must not produce spurious roots
    answer(
        r#"let x=P("x"); x.sub(1).mul(exp(x)).div(x.sub(1)).roots()"#,
        "∅",
    );
    answer(
        r#"let x=P("x"); x.mul(exp(x)).div(x).roots()"#,
        "∅",
    );

    // Identities, piecewise identities, holes, and unsupported transcendental equations must fail closed
    for src in [
        r#"let x=P("x"); Equation(x.mul(ln(x)).derivative().sub(ln(x)).sub(1), 0).solvedFor("x")"#,
        r#"let x=P("x"); Equation(x.sub(1).mul(exp(x)).div(x.sub(1)), 0).solvedFor("x")"#,
        r#"let x=P("x"); Equation(sqrt(x.pow(2)).sub(x), 0).solvedFor("x")"#,
        r#"let x=P("x"); solve(sqrt(x.pow(2)).sub(x))"#,
        r#"let x=P("x"); solve(exp(x).sub(x))"#,
        r#"let x=P("x"); solve(ln(x).add(x))"#,
        r#"let x=P("x"); solve(ln(x.pow(2)).sub(ln(x).mul(2)))"#,
        // Extrema with endpoint domain violations, intermediate gaps, holes, poles, or uncertified critical points
        r#"let x=P("x"); maximum(x.mul(ln(x)), 0, 2).value"#,
        r#"let x=P("x"); maximum(x.mul(ln(x)), -1, 2).value"#,
        r#"let x=P("x"); maximum(x.mul(root(P(4).sub(x))), 0, 5).value"#,
        r#"let x=P("x"); maximum(root(x.pow(2).sub(1)), -2, 2).value"#,
        r#"let x=P("x"); maximum(x.sub(2).div(x.sub(2)).mul(exp(x.neg())), 0, 5).value"#,
        r#"let x=P("x"); maximum(P(1).div(x.sub(2)).mul(exp(x.neg())), 0, 5).value"#,
        r#"let x=P("x"); maximum(x.mul(exp(x.neg())).add(P(0).div(x.sub(2))), 0, 5).value"#,
        r#"let x=P("x"); maximum(x.mul(exp(P(1).div(x))), -1, 1).value"#,
        r#"let x=P("x"); maximum(x.mul(exp(x.neg())), 5, 0).value"#,
        r#"let x=P("x"); maximum(x.add(sin(x)), 0, 5).value"#,
        r#"let x=P("x"); maximum(sqrt(x.pow(2)).sub(x), -1, 1).value"#,
        r#"let x=P("x"); maximum(x.mul(exp(P("y").neg())), 0, 5).value"#,
    ] {
        reject(src);
    }
}

#[test]
fn extrema_with_exact_pi_endpoints_and_bounded_trig_critical_points() {
    answer(r#"maximum(sin(P("x")).mul(63), 0, PI).value"#, "63");
    answer(r#"maximum(sin(P("x")).mul(63), 0, PI).at"#, "π/2");
    answer(r#"minimum(cos(P("x")), 0, PI).value"#, "-1");
    answer(r#"minimum(cos(P("x")), 0, PI).at"#, "π");
    answer(r#"maximum(sin(P("x").mul(PI)), 0, 1).value"#, "1");
    answer(r#"maximum(sin(P("x").mul(PI)), 0, 1).at"#, "1/2");
    answer(r#"maximum(P("x^2"), 0, PI).value"#, "π^2");
    answer(r#"maximum(P("x^2"), 0, PI).at"#, "π");
}

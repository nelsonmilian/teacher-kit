//! Exact elementary limit tests, covering the 12 examples, one-sided and
//! two-sided behavior, squeeze, oscillation, asymptotics, negative infinity,
//! and strict real-domain / smoothness counterexamples.
use math_engine_dsl::run;
use math_engine_core::Value;

fn eval(src: &str) -> Value {
    run(src, None, None)
        .unwrap_or_else(|e| panic!("{src}: {e}"))
        .value
}

fn check(src: &str, expected: &str) {
    let val = eval(src);
    assert_eq!(val.format_as(None).unwrap(), expected, "{src}");
}

fn check_latex(src: &str, expected_latex: &str) {
    let val = eval(src);
    assert_eq!(val.format_latex(None).unwrap(), expected_latex, "{src}");
}

fn check_eq(src: &str, expected_expr: &str) {
    let got = eval(src);
    let want = eval(expected_expr);
    assert!(
        math_engine_dsl::eval::values_equal(&got, &want).unwrap_or(false),
        "{src}: got {got}, expected {want}"
    );
}

fn reject(src: &str) {
    let out = run(src, None, None);
    assert!(out.is_err(), "expected error for {src}, got {out:?}");
}

#[test]
fn twelve_examples_from_examples_txt() {
    check(r#"let x=P("x");limit(tan(x).div(x), 0)"#, "1");
    check_latex(
        r#"let x=P("x");limit(root(x.add(5)).sub(root(5)).div(x), 0)"#,
        r"\frac{\sqrt{5}}{10}",
    );
    check(
        r#"let x=P("x");limit(pow(P(1).add(P(1).div(x)), x), "inf")"#,
        "e",
    );
    check(r#"let x=P("x");limit(x.mul(exp(x.neg())), "inf")"#, "0");
    check(r#"let x=P("x");limit(ln(x).div(x), "inf")"#, "0");
    check_latex(r#"let x=P("x");limit(atan(x), "inf")"#, r"\frac{\pi}{2}");
    check(r#"let x=P("x");limit(x.mul(sin(P(1).div(x))), 0)"#, "0");
    check(r#"let x=P("x");limit(ln(x), 0, "right")"#, "-∞");
    check(
        r#"let x=P("x");limit(exp(x).div(x.pow(2)), "inf")"#,
        "∞",
    );
    check(
        r#"let x=P("x");limit(sin(x), "inf")"#,
        "does not exist",
    );
    check(
        r#"let x=P("x");limit(sin(P(1).div(x)), 0)"#,
        "does not exist",
    );
    check(
        r#"let x=P("x");limit(abs(x).div(x), 0)"#,
        "does not exist",
    );

    let root_limit = eval(r#"let x=P("x");limit(root(x.add(5)).sub(root(5)).div(x), 0)"#);
    assert!(root_limit
        .matches_answer(r"\frac{\sqrt{5}}{10}", None, None)
        .unwrap());
    assert!(!root_limit
        .matches_answer(r"\frac{1}{\sqrt{5}}", None, None)
        .unwrap());
    assert!(!root_limit.matches_answer("0.2236", None, None).unwrap());
}

#[test]
fn one_sided_two_sided_signs_and_negative_infinity() {
    for (src, want) in [
        (r#"let x=P("x");limit(abs(x).div(x), 0, "right")"#, "1"),
        (r#"let x=P("x");limit(abs(x).div(x), 0, "left")"#, "-1"),
        (r#"let x=P("x");limit(abs(x.sub(2)).div(x.sub(2)), 2, "right")"#, "1"),
        (r#"let x=P("x");limit(abs(x.sub(2)).div(x.sub(2)), 2, "left")"#, "-1"),
        (r#"let x=P("x");limit(abs(x.sub(2)).div(x.sub(2)), 2)"#, "does not exist"),
        (r#"let x=P("x");limit(abs(x).div(x), "inf")"#, "1"),
        (r#"let x=P("x");limit(abs(x).div(x), "-inf")"#, "-1"),
        (r#"let x=P("x");limit(abs(x).div(x.pow(2)), 0)"#, "∞"),
        (r#"let x=P("x");limit(abs(sin(x)).div(x), 0, "right")"#, "1"),
        (r#"let x=P("x");limit(abs(sin(x)).div(x), 0, "left")"#, "-1"),
        (r#"let x=P("x");limit(abs(sin(x)).div(x), 0)"#, "does not exist"),
        (r#"let x=P("x");limit(root(x.pow(2).add(1)).div(x), "inf")"#, "1"),
        (r#"let x=P("x");limit(root(x.pow(2).add(1)).div(x), "-inf")"#, "-1"),
        (r#"let x=P("x");limit(root(x.pow(2).add(x)).sub(x), "inf")"#, "1/2"),
        (r#"let x=P("x");limit(root(x.pow(2).add(x)).sub(x), "-inf")"#, "∞"),
        (r#"let x=P("x");limit(root(x.pow(2).add(x)).add(x), "-inf")"#, "-1/2"),
        (r#"let x=P("x");limit(x.mul(exp(x.neg())), "-inf")"#, "-∞"),
        (r#"let x=P("x");limit(exp(x).div(x.pow(2)), "-inf")"#, "0"),
        (r#"let x=P("x");limit(atan(x), "-inf")"#, "-π/2"),
        (r#"let x=P("x");limit(atan(P(1).div(x)), 0, "right")"#, "π/2"),
        (r#"let x=P("x");limit(atan(P(1).div(x)), 0, "left")"#, "-π/2"),
        (r#"let x=P("x");limit(atan(P(1).div(x)), 0)"#, "does not exist"),
        (r#"let x=P("x");limit(exp(P(1).div(x)), 0, "right")"#, "∞"),
        (r#"let x=P("x");limit(exp(P(1).div(x)), 0, "left")"#, "0"),
        (r#"let x=P("x");limit(exp(P(1).div(x)), 0)"#, "does not exist"),
        (r#"let x=P("x");limit(exp(P(-1).div(x.pow(2))), 0)"#, "0"),
        (r#"let x=P("x");limit(tan(x), PI/2, "left")"#, "∞"),
        (r#"let x=P("x");limit(tan(x), PI/2, "right")"#, "-∞"),
        (r#"let x=P("x");limit(tan(x), PI/2)"#, "does not exist"),
        (r#"let x=P("x");limit(cot(x), 0, "right")"#, "∞"),
        (r#"let x=P("x");limit(cot(x), 0, "left")"#, "-∞"),
        (r#"let x=P("x");limit(cot(x), 0)"#, "does not exist"),
        (r#"let x=P("x");limit(P(1).div(P(1).sub(cos(x))), 0)"#, "∞"),
        (r#"let x=P("x");limit(root(x), 0, "right")"#, "0"),
        (r#"let x=P("x");limit(root(x.neg()), 0, "left")"#, "0"),
        (r#"let x=P("x");limit(ln(x.neg()), 0, "left")"#, "-∞"),
        (r#"let x=P("x");limit(ln(abs(x)), 0)"#, "-∞"),
        (r#"let x=P("x");limit(ln(x.pow(2)), 0)"#, "-∞"),
        (r#"let x=P("x");limit(asin(x), 1, "left")"#, "π/2"),
        (r#"let x=P("x");limit(acos(x), -1, "right")"#, "π"),
        (r#"let x=P("x");limit(root(x, 3), "-inf")"#, "-∞"),
        (r#"let x=P("x");limit(root(x, 3), 0)"#, "0"),
    ] {
        check(src, want);
    }
}

#[test]
fn squeeze_oscillation_and_bounded_counterexamples() {
    for (src, want) in [
        (r#"let x=P("x");limit(x.pow(2).mul(cos(P(1).div(x))), 0)"#, "0"),
        (r#"let x=P("x");limit(sin(x).div(x), "inf")"#, "0"),
        (r#"let x=P("x");limit(sin(x).div(x), "-inf")"#, "0"),
        (r#"let x=P("x");limit(cos(x).div(exp(x)), "inf")"#, "0"),
        (r#"let x=P("x");limit(x.add(sin(x)), "inf")"#, "∞"),
        (r#"let x=P("x");limit(x.add(sin(x)).div(x), "inf")"#, "1"),
        (r#"let x=P("x");limit(x.mul(P(2).add(sin(x))), "inf")"#, "∞"),
        (r#"let x=P("x");limit(x.mul(sin(x)), "inf")"#, "does not exist"),
        (r#"let x=P("x");limit(cos(x), "-inf")"#, "does not exist"),
        (r#"let x=P("x");limit(sin(x).mul(2).add(3), "inf")"#, "does not exist"),
        (r#"let x=P("x");limit(sin(x).pow(2), "inf")"#, "does not exist"),
        (r#"let x=P("x");limit(sin(P(1).div(x)), 0, "right")"#, "does not exist"),
        (r#"let x=P("x");limit(sin(P(1).div(x)), 0, "left")"#, "does not exist"),
        (r#"let x=P("x");limit(sin(ln(x)), 0, "right")"#, "does not exist"),
        (r#"let x=P("x");limit(x.mul(sin(ln(x))), 0, "right")"#, "0"),
    ] {
        check(src, want);
    }

    // Canceling oscillating terms must never be falsely reported as "does not exist".
    for src in [
        r#"let x=P("x");limit(sin(x).sub(sin(x)), "inf")"#,
        r#"let x=P("x");limit(sin(x).pow(2).add(cos(x).pow(2)), "inf")"#,
    ] {
        if let Ok(out) = run(src, None, None) {
            assert_ne!(
                out.value,
                Value::Text("does not exist".into()),
                "falsely claimed DNE for {src}"
            );
        }
    }
}

#[test]
fn powers_exponentials_logs_and_asymptotics() {
    check_eq(
        r#"let x=P("x");limit(pow(P(1).add(P(1).div(x)), x), "-inf")"#,
        "E",
    );
    check_eq(
        r#"let x=P("x");limit(pow(P(1).add(P(2).div(x)), x.mul(3)), "inf")"#,
        "E^6",
    );
    check_eq(
        r#"let x=P("x");limit(pow(P(1).sub(P(1).div(x)), x), "inf")"#,
        "1/E",
    );
    check_eq(
        r#"let x=P("x");limit(pow(P(1).add(x), P(1).div(x)), 0)"#,
        "E",
    );
    check(r#"let x=P("x");limit(pow(x, x), 0, "right")"#, "1");
    check(r#"let x=P("x");limit(pow(x, P(1).div(x)), "inf")"#, "1");
    check(r#"let x=P("x");limit(x.mul(ln(x)), 0, "right")"#, "0");
    check(r#"let x=P("x");limit(ln(x).pow(3).div(x), "inf")"#, "0");
    check(r#"let x=P("x");limit(exp(x).div(x.pow(20)), "inf")"#, "∞");
    check(r#"let x=P("x");limit(pow(2, x).div(pow(3, x)), "inf")"#, "0");
    check(r#"let x=P("x");limit(pow(2, x).div(pow(3, x)), "-inf")"#, "∞");
    check(
        r#"let x=P("x");limit(exp(x).mul(3).add(x.pow(2)).div(exp(x).mul(2).sub(x)), "inf")"#,
        "3/2",
    );
    check(
        r#"let x=P("x");limit(exp(x).mul(3).add(x.pow(2)).div(exp(x).mul(2).sub(x)), "-inf")"#,
        "∞",
    );
    check_eq(
        r#"let x=P("x");limit(ln(x.mul(2).add(1)).sub(ln(x.add(3))), "inf")"#,
        "ln(2)",
    );
    check(
        r#"let x=P("x");limit(P(1).div(x).sub(P(1).div(sin(x))), 0)"#,
        "0",
    );
    check(r#"let x=P("x");limit(log(x, 1/2), 0, "right")"#, "∞");
    check(r#"let x=P("x");limit(log(x, 1/2), "inf")"#, "-∞");
    check(r#"let x=P("x");limit(sin(x.mul(5)).div(sin(x.mul(2))), 0)"#, "5/2");
    check(r#"let x=P("x");limit(exp(x).sub(1).div(x), 0)"#, "1");
    check(r#"let x=P("x");limit(P(1).sub(cos(x)).div(x.pow(2)), 0)"#, "1/2");
    check_eq(
        r#"let x=P("x");limit((PI * x^2 - PI) / (x - 1), 1)"#,
        "2*PI",
    );
}

#[test]
fn invalid_domains_empty_sides_and_non_smooth_counterexamples_are_rejected() {
    for src in [
        // Empty sides and invalid real domains for ln
        r#"let x=P("x");limit(ln(x), 0)"#,
        r#"let x=P("x");limit(ln(x), 0, "left")"#,
        r#"let x=P("x");limit(ln(x), -2)"#,
        r#"let x=P("x");limit(ln(x), "-inf")"#,
        r#"let x=P("x");limit(ln(x).div(x), "-inf")"#,
        r#"let x=P("x");limit(ln(x.neg()), 0, "right")"#,
        r#"let x=P("x");limit(ln(x.pow(2).neg()), 0)"#,
        // Empty sides and isolated points for even roots
        r#"let x=P("x");limit(root(x), 0)"#,
        r#"let x=P("x");limit(root(x), 0, "left")"#,
        r#"let x=P("x");limit(root(x), -1)"#,
        r#"let x=P("x");limit(root(x), "-inf")"#,
        r#"let x=P("x");limit(root(x.neg()), 0, "right")"#,
        r#"let x=P("x");limit(root(x.pow(2).neg()), 0)"#,
        r#"let x=P("x");limit(root(x.pow(2).neg()), 0, "right")"#,
        r#"let x=P("x");limit(root(x.pow(2).neg()), 0, "left")"#,
        r#"let x=P("x");limit(root(x.sub(1)), 1)"#,
        r#"let x=P("x");limit(root(x.sub(1)), 1, "left")"#,
        // Inverse trig domain boundaries
        r#"let x=P("x");limit(asin(x), 1)"#,
        r#"let x=P("x");limit(asin(x), 1, "right")"#,
        r#"let x=P("x");limit(asin(P(1).add(x.pow(2))), 0)"#,
        r#"let x=P("x");limit(acos(x), -1, "left")"#,
        r#"let x=P("x");limit(acos(x), "inf")"#,
        // Products/powers that must not ignore an empty-domain factor
        r#"let x=P("x");limit(x.mul(ln(x)), 0)"#,
        r#"let x=P("x");limit(x.mul(sin(ln(x))), 0)"#,
        r#"let x=P("x");limit(0 * ln(x), 0, "left")"#,
        r#"let x=P("x");limit(pow(x, x), 0)"#,
        r#"let x=P("x");limit(pow(x, x), 0, "left")"#,
        r#"let x=P("x");limit(pow(-2, x), "inf")"#,
        // Broken / oscillating domains
        r#"let x=P("x");limit(ln(sin(x)), "inf")"#,
        r#"let x=P("x");limit(root(sin(x)), "inf")"#,
        r#"let x=P("x");limit(root(x.mul(sin(P(1).div(x)))), 0)"#,
        r#"let x=P("x");limit(P(1).div(x.mul(sin(P(1).div(x)))), 0)"#,
        // Invalid limit target or arguments
        r#"limit(42, "bogus")"#,
        r#"limit(42, I)"#,
        r#"let x=P("x");limit(x, "inf", "right")"#,
        r#"let x=P("x");limit(x, "-inf", "left")"#,
        r#"limit(sin(P("x")) + P("y"), 0)"#,
    ] {
        reject(src);
    }

    // Boas-style denominator whose derivative vanishes infinitely often:
    // must never apply L'Hopital unsoundly to return a wrong value.
    let boas = r#"let x=P("x");limit(x.add(sin(x).mul(cos(x))).div(exp(sin(x)).mul(x.add(sin(x).mul(cos(x))))), "inf")"#;
    if let Ok(out) = run(boas, None, None) {
        assert_eq!(out.value, Value::Text("does not exist".into()));
    }
}

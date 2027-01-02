//! Regression tests for Batch 1 high-priority gaps from `docs/llm-math-tool-gaps.md`.
use math_engine_dsl::run;

fn shown(src: &str) -> String {
    let outcome = run(src, None, None).unwrap_or_else(|e| panic!("{src}: {e}"));
    outcome
        .value
        .format_as(None)
        .unwrap_or_else(|_| outcome.value.to_string())
}

fn refused(src: &str, expected_substrings: &[&str]) {
    let err = run(src, None, None)
        .expect_err(&format!("expected refusal for: {src}"))
        .to_string();
    for needle in expected_substrings {
        assert!(
            err.contains(needle),
            "{src}: expected error containing {needle:?}, got: {err}"
        );
    }
}

#[test]
fn derivative_domains_survive_substitution_and_solving() {
    assert_eq!(shown(r#"solve((ln(P("x")) + P("x")).derivative())"#), "∅");
    assert_eq!(shown(r#"(ln(P("x")) + P("x")).derivative().roots()"#), "∅");
    assert_eq!(shown(r#"solve((ln(P("x")) - P("x")).derivative())"#), "1");
    assert_eq!(
        shown(r#"solve((ln(P("x")^2 - 1) - P("x")).derivative())"#),
        "1 + √2"
    );
    assert_eq!(shown(r#"ln(P("x")).derivative().at(2)"#), "1/2");
    assert_eq!(shown(r#"limit(ln(P("x")).derivative(), 2)"#), "1/2");
    assert_eq!(shown(r#"limit(ln(P("x")).derivative(), 0, "right")"#), "∞");
    // Formal derivative equality is preserved even though point/integral paths check ln's domain.
    assert_eq!(shown(r#"ln(P("x")).derivative().eq(1 / P("x"))"#), "true");
    let ln_deriv = run(r#"ln(P("x")).derivative()"#, None, None).unwrap();
    assert!(
        ln_deriv.value.matches_answer(r"\frac{1}{x}", None, None).unwrap(),
        "formal derivative ln(x)' should match answer \\frac{{1}}{{x}}"
    );
    assert_eq!(shown(r#"ln(P("x")).derivative().at(P("x + 1")).at(1)"#), "1/2");
    assert!(run(r#"ln(P("x")).derivative().at(P("x + 1")).at(-2)"#, None, None).is_err());
    assert!(run(r#"ln(P("x")).derivative().at(record("x", -1))"#, None, None).is_err());
    assert_eq!(shown(r#"integral(ln(P("x")).derivative(), 1, 2)"#), "ln(2)");
    assert!(run(r#"integral((ln(P("x")) + P("x")).derivative(), 1, 2)"#, None, None).is_ok());

    for bad in [
        r#"ln(P("x")).derivative().at(-1)"#,
        r#"ln(P("x")).derivative().at(0)"#,
        r#"ln(P("x")).derivative().derivative().at(-1)"#,
        r#"log(P("x"), 3).derivative().at(-1)"#,
        r#"integral(ln(P("x")).derivative(), -2, -1)"#,
        r#"integral((ln(P("x")) + P("x")).derivative(), -2, -1)"#,
        r#"integral(ln(P("x")^2 - 1).derivative(), -2, 2)"#,
        r#"integral(ln(P("x")).derivative().derivative(), -2, "-inf")"#,
        r#"ln(P("x") / P("x + 1")).derivative().at(-1/2)"#,
        r#"limit(ln(P("x")).derivative(), -1)"#,
        r#"limit(ln(P("x")).derivative(), 0, "left")"#,
    ] {
        assert!(run(bad, None, None).is_err(), "expected refusal for {bad}");
    }
}

#[test]
fn abs_derivatives_handle_smooth_zeros_and_refuse_corners() {
    assert_eq!(shown(r#"abs(P("x")^2).derivative()"#), "2x");
    assert_eq!(shown(r#"abs(P("x")^2).derivative().at(0)"#), "0");
    assert_eq!(shown(r#"derivative(abs(P("x")^2), 0)"#), "0");
    assert_eq!(shown(r#"abs(-P("x")^2).derivative().at(0)"#), "0");
    assert_eq!(shown(r#"abs((P("x") - 2)^2).derivative().at(2)"#), "0");
    assert_eq!(shown(r#"abs(P("x")^3).derivative().at(0)"#), "0");
    assert_eq!(shown(r#"derivative(abs(P("x")^3), 0)"#), "0");
    assert_eq!(shown(r#"abs(P("x")^3).derivative().at(record("x", 0))"#), "0");
    assert_eq!(shown(r#"abs(P("x")^3).derivative().at(-2)"#), "-12");
    assert_eq!(shown(r#"abs(P("x")^3).derivative().at(2)"#), "12");
    assert_eq!(shown(r#"abs(P("x")^2 * (P("x") - 1)).derivative().at(0)"#), "0");

    for bad in [
        r#"abs(P("x")).derivative().at(0)"#,
        r#"derivative(abs(P("x")), 0)"#,
        r#"abs(P("2x - 4")).derivative().at(2)"#,
        r#"abs(P("x")^2 * (P("x") - 1)).derivative().at(1)"#,
    ] {
        assert!(run(bad, None, None).is_err(), "expected refusal for {bad}");
    }
}

#[test]
fn corners_returns_feasible_vertices_and_checks_attainment() {
    // Valid partial-exclusion case: x >= 0, y >= 0, x + y <= 4, x < 4 excludes only (4, 0).
    assert_eq!(
        shown(r#"corners([[1,0,">=",0],[0,1,">=",0],[1,1,"<=",4],[1,0,"<",4]])"#),
        "(0, 0), (0, 4)"
    );
    assert_eq!(
        shown(r#"len(corners([[1,0,">=",0],[0,1,">=",0],[1,1,"<=",4],[1,0,"<",4]]))"#),
        "2"
    );
    assert_eq!(
        shown(r#"greatest(corners([[1,0,">=",0],[0,1,">=",0],[1,1,"<=",4],[1,0,"<",4]]), [0, 1])"#),
        "(0, 4)"
    );
    assert_eq!(
        shown("let cs = corners([[1,0,\">=\",0],[0,1,\">=\",0],[1,1,\"<=\",4],[1,0,\"<\",4]])\ngreatest(cs, [0, 1])"),
        "(0, 4)"
    );
    assert_eq!(
        shown(r#"least(corners([[1,0,">=",0],[0,1,">=",0],[1,1,"<=",4],[1,0,"<",4]]), [1, 1])"#),
        "(0, 0)"
    );
    refused(
        r#"greatest(corners([[1,0,">=",0],[0,1,">=",0],[1,1,"<=",4],[1,0,"<",4]]), [1, 0])"#,
        &["no attained maximum", "(4, 0)"],
    );
    refused(
        r#"greatest(corners([[1,0,">=",0],[0,1,">=",0],[1,1,"<=",4],[1,0,"<",4]]), [2, 1])"#,
        &["no attained maximum", "(4, 0)"],
    );
    refused(
        r#"least(corners([[1,0,">=",0],[0,1,">=",0],[1,1,"<=",4],[1,0,"<",4]]), [-1, 0])"#,
        &["no attained minimum", "(4, 0)"],
    );

    // Half-open triangle: x >= 0, y >= 0, x + y < 4 keeps (0, 0) as feasible.
    assert_eq!(
        shown(r#"corners([[1,0,">=",0],[0,1,">=",0],[1,1,"<",4]])"#),
        "(0, 0)"
    );
    assert_eq!(
        shown(r#"least(corners([[1,0,">=",0],[0,1,">=",0],[1,1,"<",4]]), [1, 2])"#),
        "(0, 0)"
    );
    assert_eq!(
        shown(r#"greatest(corners([[1,0,">=",0],[0,1,">=",0],[1,1,"<",4]]), [-1, -1])"#),
        "(0, 0)"
    );
    refused(
        r#"greatest(corners([[1,0,">=",0],[0,1,">=",0],[1,1,"<",4]]), [1, 2])"#,
        &["no attained maximum"],
    );

    // Open-region no-max cases: x > 0, y > 0, x + y < 4.
    refused(
        r#"greatest(corners([[1,1,"<",4],[1,0,">",0],[0,1,">",0]]), [1, 2])"#,
        &["excluded by strict"],
    );
    refused(
        r#"greatest(corners([[1,1,"<",4],[1,0,">",0],[0,1,">",0]]), [-1, -1])"#,
        &["excluded by strict"],
    );
    refused(
        r#"least(corners([[1,1,"<",4],[1,0,">",0],[0,1,">",0]]), [1, 2])"#,
        &["excluded by strict"],
    );

    // Contradictory and infeasible regions.
    refused(
        r#"corners([[1,0,"<",0],[1,0,">=",0],[0,1,">=",0]])"#,
        &["excluded by strict"],
    );
    refused(
        r#"corners([[1,0,">=",0],[0,1,">=",0],[1,0,"<=",-1]])"#,
        &["no feasible corners"],
    );

    // Non-binding strict bound keeps all 3 corners.
    assert_eq!(
        shown(r#"len(corners([[1,0,">=",0],[0,1,">=",0],[1,1,"<=",4],[1,0,"<",10]]))"#),
        "3"
    );
}

#[test]
fn authored_checks_keep_double_slash_comments() {
    assert_eq!(shown("// comment\n7 / 2"), "7/2");
    assert_eq!(shown("3 + 4 // seven"), "7");
    assert_eq!(shown("3 + 4 // 2 apples"), "7");
    assert_eq!(shown("3 + 4 // (note)"), "7");
    assert_eq!(shown("let x = 3 // total apples\nx + 1"), "4");
}

#[test]
fn solve_accepts_equation_and_inequality_values() {
    assert_eq!(shown(r#"solve(Equation(P("x^2"), 4))"#), "-2, 2");
    assert_eq!(shown(r#"solve(Equation(sqrt(P("x")), 2))"#), "4");
    assert_eq!(
        shown(r#"solve(Equation(P("x^2 - 1") / P("x - 1"), 2))"#),
        "∅"
    );
    assert_eq!(shown(r#"solve(Inequality("2x + 1", "<", "9"))"#), "(-∞, 4)");
}

#[test]
fn runnable_repairs_for_common_llm_mistakes() {
    refused(
        r#"sum(map(range(0, 5), "n", if(n == 0, 1, 0)))"#,
        &["if a > b { a } else { b }"],
    );
    refused(
        "if 1 == 1 then 2 else 3",
        &["if a > b { a } else { b }"],
    );
    refused(
        "factor(2047)",
        &["unknown function 'factor'", "primes(2047)", ".factored()"],
    );
    refused(
        "factor(12)",
        &["unknown function 'factor'", "primes(12)", ".factored()"],
    );
    refused("float(1/3)", &["unknown function 'float'", "round("]);
    refused(r#"P("pi")"#, &[r#"PI * P("r") ^ 2"#, r#"P("p*i") is p times i"#]);
    refused(r#"P("pi*x")"#, &[r#"PI * P("r") ^ 2"#, r#"P("p*i") is p times i"#]);
    refused(r#"P("2pi*r")"#, &[r#"PI * P("r") ^ 2"#, r#"P("p*i") is p times i"#]);
    assert_eq!(shown(r#"P("p*i")"#), "ip");
    refused(r#"P("sqrt(3)*x")"#, &[r#"sqrt(2) * P("x")"#]);
}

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
    assert!(
        !matches!(
            run(r#"ln(P("x")).derivative().eq(1 / P("x"))"#, None, None),
            Ok(v) if v.value == math_engine_core::Value::Bool(true)
        ),
        "ln(x)' must not equal 1/x because their domains differ"
    );

    for bad in [
        r#"ln(P("x")).derivative().at(-1)"#,
        r#"ln(P("x")).derivative().at(0)"#,
        r#"ln(P("x")).derivative().derivative().at(-1)"#,
        r#"log(P("x"), 3).derivative().at(-1)"#,
        r#"integral(ln(P("x")).derivative(), -2, -1)"#,
        r#"ln(P("x") / P("x + 1")).derivative().at(-1/2)"#,
        r#"limit(ln(P("x")).derivative(), -1)"#,
        r#"limit(ln(P("x")).derivative(), 0, "left")"#,
    ] {
        assert!(run(bad, None, None).is_err(), "expected refusal for {bad}");
    }
}

#[test]
fn corners_refuses_strict_boundaries_that_exclude_vertices() {
    refused(
        r#"corners([[1,0,"<",0],[1,0,">=",0],[0,1,">=",0]])"#,
        &["closed boundaries"],
    );
    refused(
        r#"greatest(corners([[1,1,"<",4],[1,0,">",0],[0,1,">",0]]), [1,2])"#,
        &["closed boundaries"],
    );
    refused(
        r#"greatest(corners([[1,0,">=",0],[0,1,">=",0],[1,1,"<",4]]), [1,2])"#,
        &["closed boundaries"],
    );
    assert_eq!(
        shown(r#"len(corners([[1,0,">=",0],[0,1,">=",0],[1,1,"<=",4],[1,0,"<",10]]))"#),
        "3"
    );
}

#[test]
fn inline_double_slash_suggests_floor_division() {
    for src in [
        "7 // 2",
        "let n = 7\nn // 2",
        "let a = 7\nlet b = 2\na // b",
        "(factorial(6) // factorial(2))",
        "(factorial(6) // factorial(2)) * (1 == 1 ? 1 : 0)",
    ] {
        refused(src, &["floor("]);
    }
    assert_eq!(shown("// comment\n7 / 2"), "7/2");
    assert_eq!(shown("3 + 4 // seven"), "7");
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
        &["if n == 0 { 1 } else { 0 }"],
    );
    refused(
        "if 1 == 1 then 2 else 3",
        &["if n == 0 { 1 } else { 0 }"],
    );
    refused(
        "factor(2047)",
        &["unknown function 'factor'", "primes(2047)", ".factored()"],
    );
    refused("float(1/3)", &["unknown function 'float'", "round("]);
    refused(r#"P("pi*x")"#, &[r#"PI * P("r") ^ 2"#]);
    refused(r#"P("2pi*r")"#, &[r#"PI * P("r") ^ 2"#]);
    assert_eq!(shown(r#"P("p*i")"#), "ip");
    refused(r#"P("sqrt(3)*x")"#, &[r#"sqrt(3) * P("x")"#]);
}

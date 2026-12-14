use kit_dsl::run;
use kit_math::solver::Interval;

#[test]
fn polynomial_parsing_never_silently_removes_a_hole() {
    for expr in ["x^2/x", "(x-3)^2/(x-3)", "1/(1/x)", "x*(1/x)"] {
        let result = run(&format!("solve(P(\"{expr}\"))"), None, None);
        assert!(result.is_err(), "{expr} gave {result:?}");
    }
    for expr in ["(x-3)^2", "x/2-3/2"] {
        assert!(run(&format!("solve(P(\"{expr}\"))"), None, None).is_ok());
    }
}

#[test]
fn real_fractional_powers_take_the_reduced_odd_root_first() {
    for (expr, expected) in [
        ("(-8)^(1/3)", "-2"),
        ("(-8)^(2/6)", "-2"),
        ("(-8)^(2/3)", "4"),
        ("(-8)^(-1/3)", "-1/2"),
        ("(-32/243)^(1/5)", "-2/3"),
        ("(-3)^(1/3)", "-∛3"),
    ] {
        assert_eq!(run(expr, None, None).unwrap().value.to_string(), expected);
    }
    for expr in ["(-8)^(1/2)", "0^(-1/3)", "(-3)^(1/4)"] {
        assert!(run(expr, None, None).is_err(), "{expr}");
    }
}

#[test]
fn infinity_has_a_sign_and_is_always_open() {
    for text in ["(3, -∞)", "(3, ∞]", "[−∞, 3)", "(∞, 3)", "(3, -\\infty)"] {
        assert!(Interval::read(text).is_none(), "{text}");
    }
    for text in ["(3, +∞)", "(3, ∞)", "(−∞, 3]", "(-\\infty, 3)"] {
        assert!(Interval::read(text).is_some(), "{text}");
    }
}

#[test]
fn solve_displays_real_roots_in_ascending_order_for_either_sign() {
    for expr in ["solve(P(-1,0,2))", "solve(P(1,0,-2))"] {
        let solved = run(expr, None, None).unwrap().value;
        assert_eq!(solved.format_as(None).unwrap(), "-√2, √2");
    }
}

#[test]
fn dsl_interval_constructor_requires_correctly_signed_infinite_ends() {
    assert!(run(r#"Interval("-inf", false, 3, true)"#, None, None).is_ok());
    assert!(run(r#"Interval(3, false, "+inf", false)"#, None, None).is_ok());
    assert!(run(r#"Interval("+inf", false, 3, true)"#, None, None).is_err());
    assert!(run(r#"Interval(3, false, "-∞", false)"#, None, None).is_err());
}

/// Whether the check's value is the answer as stated, with `positive` the letters said to be above zero.
fn states(check: &str, stated: &str, positive: &str) -> bool {
    kit_math::assume::with_positive(positive.chars().collect(), || {
        let value = run(check, None, None).unwrap().value;
        value.matches_answer(stated, Some(kit_math::ShowAs::Math), None).unwrap_or(false)
    })
}

#[test]
fn a_log_of_one_term_is_the_logs_of_its_letters_sizes_on_the_same_domain() {
    let x = "let x=P(\"x\"); let y=P(\"y\"); ";
    for (check, right, wrong) in [
        ("ln(x^2)", vec![r"2\ln|x|", r"\ln(x^2)", r"\ln|x^2|"], vec![r"2\ln x", r"\ln x"]),
        ("ln(x^3)", vec![r"3\ln x", r"\ln(x^3)"], vec![r"3\ln|x|"]),
        ("ln(x^2*y)", vec![r"2\ln|x| + \ln y", r"\ln(x^2y)"], vec![r"2\ln x + \ln y", r"\ln|x| + \ln y"]),
        // xy is above zero where both are below zero too: ln x + ln y has a smaller domain, and ln|x| + ln|y| a
        // larger one.
        ("ln(x*y)", vec![r"\ln(xy)", r"\ln(yx)"], vec![r"\ln x + \ln y", r"\ln|x| + \ln|y|"]),
        ("ln(x/y)", vec![r"\ln\left(\frac{x}{y}\right)", r"-\ln\left(\frac{y}{x}\right)"], vec![r"\ln x - \ln y", r"\ln|x| - \ln|y|"]),
        ("ln(-x)", vec![r"\ln(-x)"], vec![r"\ln x", r"\ln|x|"]),
        ("root(x^2*y^2)", vec!["|x||y|", "|xy|", r"\sqrt{x^2y^2}"], vec!["xy", "x|y|"]),
    ] {
        let check = format!("{x}{check}");
        for s in right {
            assert!(states(&check, s, ""), "{check} = {s}");
        }
        for s in wrong {
            assert!(!states(&check, s, ""), "{check} != {s}");
        }
    }
    // Said to be above zero, the letters need no bars, and the forms without them are the same.
    let check = format!("{x}ln(x^2*y)");
    for s in [r"2\ln x + \ln y", r"2\ln|x| + \ln y", r"\ln(x^2y)"] {
        assert!(states(&check, s, "xy"), "{s}");
    }
    // With x above zero, both have a value where y is: the same function. With only y, ln x leaves out x below zero.
    assert!(states(&check, r"2\ln x + \ln y", "x"));
    assert!(!states(&check, r"2\ln x + \ln y", "y"));
}

#[test]
fn an_even_root_of_a_power_is_integrated_and_taken_to_a_limit_as_a_size() {
    for (check, expected) in [
        ("let x=P(\"x\"); root(x^2).integral(-1, 1)", "1"),
        ("let x=P(\"x\"); root((x-1)^2).integral(0, 2)", "1"),
        ("let x=P(\"x\"); root(x^4, 4).integral(-2, 2)", "4"),
        ("let x=P(\"x\"); limit(root(x^2)/x, 0, \"right\")", "1"),
        ("let x=P(\"x\"); limit(root(x^2)/x, \"-inf\")", "-1"),
    ] {
        assert_eq!(run(check, None, None).unwrap().value.to_string(), expected, "{check}");
    }
    let none = run("let x=P(\"x\"); limit(root(x^2)/x, 0)", None, None).unwrap().value.to_string();
    assert!(none.contains("not exist"), "{none}");
}

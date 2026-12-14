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

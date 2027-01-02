//! Stream B1 + B2 verification tests: complete solutions, principal branch labels,
//! parametric/singular systems, smooth-zero derivatives, domain guards, and angle conventions.
use math_engine_core::Value;
use math_engine_dsl::{run, EvalOutcome};

fn eval(src: &str) -> EvalOutcome {
    run(src, None, None).unwrap_or_else(|e| panic!("{src}: {e}"))
}

fn shown(src: &str) -> String {
    let out = eval(src);
    out.value
        .format_as(None)
        .unwrap_or_else(|_| out.value.to_string())
}

fn conds(src: &str) -> Vec<String> {
    eval(src).value.conditions()
}

fn refused(src: &str) {
    assert!(run(src, None, None).is_err(), "expected refusal for: {src}");
}

#[test]
fn b1_complete_real_solutions_for_equations_and_inequalities() {
    assert_eq!(shown(r#"solve(Equation(P("x^2"), 4))"#), "-2, 2");
    assert_eq!(shown(r#"solve(Equation(P("x^4"), 16))"#), "-2, 2");
    assert_eq!(shown(r#"solve(Equation(P("x^2"), 0))"#), "0");
    assert_eq!(shown(r#"solve(Equation(P("x^2"), -4))"#), "∅");
    assert_eq!(shown(r#"solve(Inequality(abs(P("x")), "<", 3))"#), "(-3, 3)");
    assert_eq!(shown(r#"solve(Inequality(sqrt(P("x")), "<=", 2))"#), "[0, 4]");
    assert_eq!(shown(r#"solve(Inequality(1 / P("x"), ">", 0))"#), "(0, ∞)");
    assert_eq!(
        shown(r#"solve(Inequality((P("x")^2 - 1) / (P("x") - 1), ">", 0))"#),
        "(-1, 1) ∪ (1, ∞)"
    );
    assert_eq!(
        shown(r#"solve(Equation((P("x")^2 - 1) / (P("x") - 1), 2))"#),
        "∅"
    );
}

#[test]
fn b1_solved_for_principal_branch_labels_and_degenerate_conditions() {
    // Even roots with nonzero RHS label principal branch + other real branch.
    for (expr, branch_needle) in [
        (r#"Equation(P("x^2"), 4).solvedFor("x")"#, "x = -2"),
        (r#"Equation(P("x^4"), 16).solvedFor("x")"#, "x = -2"),
        (r#"Equation(P("x^2"), 2).solvedFor("x")"#, "x = -√2"),
        (r#"Equation(P("A"), PI * P("r^2")).solvedFor("r")"#, "principal (nonnegative) branch"),
        (r#"Equation(P("E"), P("m*v^2") / 2).solvedFor("v")"#, "principal (nonnegative) branch"),
    ] {
        let cs = conds(expr);
        assert!(
            cs.iter().any(|c| c.contains(branch_needle)),
            "{expr}: expected condition containing {branch_needle:?}, got {cs:?}"
        );
    }

    // Unique roots (zero, odd power, linear, or assumed positive) must NOT emit principal branch label.
    for expr in [
        r#"Equation(P("x^2"), 0).solvedFor("x")"#,
        r#"Equation(P("x^3"), -8).solvedFor("x")"#,
        r#"Equation(P("2x + 3"), 11).solvedFor("x")"#,
    ] {
        let cs = conds(expr);
        assert!(
            !cs.iter().any(|c| c.contains("principal")),
            "{expr}: unexpected principal label in {cs:?}"
        );
    }
    let positive_x = math_engine_core::assume::with_positive(['x'].into_iter().collect(), || {
        eval(r#"Equation(P("x^2"), 25).solvedFor("x")"#)
    });
    assert!(
        !positive_x.value.conditions().iter().any(|c| c.contains("principal")),
        "assumed positive x should omit principal label: {:?}",
        positive_x.value.conditions()
    );

    // Parametric linear & quadratic conditions.
    let ax0 = conds(r#"Equation(P("a*x"), 0).solvedFor("x")"#);
    assert!(ax0.iter().any(|c| c.contains("a ≠ 0") && c.contains("every real x")), "{ax0:?}");

    let am3 = conds(r#"Equation(P("(a - 3)*x"), 0).solvedFor("x")"#);
    assert!(am3.iter().any(|c| c.contains("a ≠ 3") && c.contains("every real x")), "{am3:?}");

    let ax2a = conds(r#"Equation(P("a*x + 2*a"), 0).solvedFor("x")"#);
    assert!(ax2a.iter().any(|c| c.contains("a ≠ 0") && c.contains("every real x")), "{ax2a:?}");

    assert_eq!(shown(r#"Equation(P("a*x^2"), 0).solvedFor("x")"#), "x = 0");
    let ax20 = conds(r#"Equation(P("a*x^2"), 0).solvedFor("x")"#);
    assert!(ax20.iter().any(|c| c.contains("a ≠ 0") && c.contains("every real x")), "{ax20:?}");

    assert_eq!(shown(r#"Equation(P("a*x^2"), P("4*a")).solvedFor("x")"#), "x = 2");
    let ax24a = conds(r#"Equation(P("a*x^2"), P("4*a")).solvedFor("x")"#);
    assert!(ax24a.iter().any(|c| c.contains("x = -2")), "{ax24a:?}");
    assert!(ax24a.iter().any(|c| c.contains("a ≠ 0") && c.contains("every real x")), "{ax24a:?}");

    let ax5 = conds(r#"Equation(P("a*x"), 5).solvedFor("x")"#);
    assert!(ax5.iter().any(|c| c.contains("a ≠ 0")), "{ax5:?}");
    assert!(!ax5.iter().any(|c| c.contains("every real")), "{ax5:?}");

    let xa0 = conds(r#"Equation(P("x") / P("a"), 0).solvedFor("x")"#);
    assert!(xa0.iter().any(|c| c.contains("a ≠ 0")), "{xa0:?}");
    assert!(!xa0.iter().any(|c| c.contains("every real")), "{xa0:?}");
}

#[test]
fn b1_singular_systems_classify_and_satisfy_equations() {
    assert_eq!(shown("solve([[1,1,2],[2,2,4]])"), "(t, -t + 2)");
    assert!(conds("solve([[1,1,2],[2,2,4]])")
        .iter()
        .any(|c| c.contains("infinitely many") && c.contains("t")));
    assert_eq!(shown("solve([[1,1,2],[2,2,5]])"), "∅");

    assert_eq!(shown("solve_linear(Matrix([[1,1],[2,2]]), [2, 4])"), "(t, -t + 2)");
    assert_eq!(shown("solve_linear(Matrix([[1,1],[2,2]]), [2, 5])"), "∅");

    assert_eq!(shown(r#"solve([Equation(P("x+y"), 2), Equation(P("2x+2y"), 4)])"#), "(t, -t + 2)");
    assert_eq!(shown(r#"solve([Equation(P("x+y"), 2), Equation(P("2x+2y"), 5)])"#), "∅");
    assert_eq!(
        shown(r#"solve([Equation(P("2x-2y"), 12), Equation(P("4x+5y"), 24)], ["y", "x"])"#),
        "(0, 6)"
    );

    assert_eq!(
        shown(r#"Equation(P("x+y"), 2).meets(Equation(P("2x+2y"), 4))"#),
        "(t, -t + 2)"
    );
    refused(r#"Equation(P("x+y"), 2).meets(Equation(P("2x+2y"), 5))"#);

    // Vertical, horizontal, all-zero, and 3x3 singular systems.
    assert_eq!(shown("solve([[1,0,3],[2,0,6]])"), "(3, t)");
    assert_eq!(shown("solve([[0,1,4],[0,2,8]])"), "(t, 4)");
    assert_eq!(shown("solve([[0,0,0],[0,0,0]])"), "(t, s)");
    assert_eq!(shown("solve([[0,0,0],[0,0,1]])"), "∅");
    assert_eq!(shown("solve([[1,1,1,3],[2,2,2,6],[3,3,3,9]])"), "(-s - t + 3, t, s)");
    assert_eq!(shown("solve([[1,1,1,3],[2,2,2,6],[3,3,3,10]])"), "∅");

    // Property test: every sampled point on the parametric family satisfies the equations exactly.
    for k in -5..=5 {
        let pt = eval(&format!("solve([[1,1,2],[2,2,4]]).at({k})")).value;
        let Value::Point(p) = pt else {
            panic!("expected Point for k={k}, got {pt:?}");
        };
        assert_eq!(p.x.clone() + p.y.clone(), math_engine_core::Rational::from_i64(2));

        let vert = eval(&format!("solve([[1,0,3],[2,0,6]]).at({k})")).value;
        let Value::Point(vp) = vert else {
            panic!("expected Point for vertical k={k}, got {vert:?}");
        };
        assert_eq!(vp.x, math_engine_core::Rational::from_i64(3));
    }

    // 2-parameter family evaluation with record(...)
    let pt3 = eval(r#"solve([[1,1,1,3],[2,2,2,6],[3,3,3,9]]).at(record("t", 1, "s", -2))"#).value;
    let Value::List(coords) = pt3 else {
        panic!("expected List, got {pt3:?}");
    };
    assert_eq!(coords.len(), 3);
    assert_eq!(
        format!("{}, {}, {}", coords[0], coords[1], coords[2]),
        "4, 1, -2"
    );
}

#[test]
fn b2_smooth_zero_slopes_corners_and_direct_vs_substitution_parity() {
    // Smooth zeros: both direct derivative(f, x0) and f.derivative().at(x0) give 0.
    for (expr, point) in [
        (r#"sqrt(P("x")^4)"#, "0"),
        (r#"sqrt(9 * P("x")^4)"#, "0"),
        (r#"sqrt(2 * P("x")^4)"#, "0"),
        (r#"sqrt((P("x") - 2)^4)"#, "2"),
        (r#"sqrt(P("x")^6)"#, "0"),
        (r#"sqrt(P("x")^4 + P("x")^6)"#, "0"),
        (r#"sqrt(sin(P("x"))^4)"#, "0"),
        (r#"abs(P("x")^3)"#, "0"),
        (r#"abs((P("x") + 1)^3)"#, "-1"),
    ] {
        let direct = shown(&format!("derivative({expr}, {point})"));
        let subst = shown(&format!("({expr}).derivative().at({point})"));
        assert_eq!(direct, "0", "direct failed for {expr} at {point}");
        assert_eq!(subst, "0", "subst failed for {expr} at {point}");
    }

    // abs(a * x^2) across negative, zero, rational, irrational, and transcendental constants.
    for coeff in ["-7", "-1", "0", "1/3", "5", "sqrt(2)", "-PI"] {
        let expr = format!(r#"abs(({coeff}) * P("x")^2)"#);
        let direct = shown(&format!("derivative({expr}, 0)"));
        assert_eq!(direct, "0", "direct failed for a={coeff}");
        if coeff == "0" {
            assert_eq!(shown(&format!("({expr}).derivative()")), "0", "deriv failed for a=0");
        } else {
            let subst = shown(&format!("({expr}).derivative().at(0)"));
            assert_eq!(subst, "0", "subst failed for a={coeff}");
        }
    }

    // Symbolic parameter a in abs(a * x^2).
    assert_eq!(
        shown(r#"abs(P("a") * P("x")^2).derivative("x").at(record("x", 0))"#),
        "0"
    );
    for c in ["-3", "0", "4"] {
        assert_eq!(
            shown(&format!(
                r#"abs(P("a") * P("x")^2).derivative("x").at(record("a", {c}, "x", 0))"#
            )),
            "0"
        );
    }

    // Nonzero slopes away from zero agree between direct and substitution.
    for (expr, point, expected) in [
        (r#"sqrt(P("x")^4)"#, "-3", "-6"),
        (r#"sqrt(P("x")^6)"#, "-2", "-12"),
        (r#"abs(P("x")^3)"#, "-2", "-12"),
        (r#"abs(-3 * P("x")^2)"#, "2", "12"),
        (r#"abs(-3 * P("x")^2)"#, "-2", "-12"),
    ] {
        assert_eq!(shown(&format!("derivative({expr}, {point})")), expected, "{expr} at {point}");
        assert_eq!(shown(&format!("({expr}).derivative().at({point})")), expected, "{expr} at {point}");
    }

    // Genuine corners, cusps, and domain edges fail closed on BOTH paths.
    for (expr, point) in [
        (r#"abs(P("x"))"#, "0"),
        (r#"abs(P("x") - 3)"#, "3"),
        (r#"abs(2 * P("x") + 1)"#, "-1/2"),
        (r#"abs(P("x")^2 - 1)"#, "1"),
        (r#"abs(P("x")^2 - 1)"#, "-1"),
        (r#"sqrt(P("x")^2)"#, "0"),
        (r#"sqrt((P("x") - 1)^2)"#, "1"),
        (r#"sqrt(P("x")^2 + P("x")^4)"#, "0"),
        (r#"sqrt(P("x"))"#, "0"),
        (r#"sqrt(P("x")^3)"#, "0"),
        (r#"sqrt(-P("x")^4)"#, "0"),
    ] {
        refused(&format!("derivative({expr}, {point})"));
        refused(&format!("({expr}).derivative().at({point})"));
    }

    // Log guards and cancelled holes preserved in conditions.
    assert!(conds(r#"ln(P("x")).derivative()"#).iter().any(|c| c.contains("x > 0")));
    assert!(conds(r#"log(P("x"), 10).derivative()"#).iter().any(|c| c.contains("x > 0")));
    assert!(conds(r#"(P("x")^2 - 1) / (P("x") - 1)"#).iter().any(|c| c.contains("x ≠ 1")));
    assert!(conds(r#"((P("x")^2 - 1) / (P("x") - 1)).derivative()"#).iter().any(|c| c.contains("x ≠ 1")));
    refused(r#"((P("x")^2 - 1) / (P("x") - 1)).derivative().at(1)"#);
    refused(r#"derivative((P("x")^2 - 1) / (P("x") - 1), 1)"#);
}

#[test]
fn b2_angle_convention_metadata_tracks_degrees_radians_and_mixed() {
    for src in ["sin(30)", "sin(degrees(30))", "round(sin(1), 4)"] {
        let out = eval(src);
        let note = out.angles.as_deref().unwrap_or("");
        assert!(note.contains("degrees"), "{src}: expected degrees note, got {note:?}");
    }
    for src in [
        r#"sin(P("x"))"#,
        r#"sin(P("x")).at(1)"#,
        r#"round(sin(P("x")).at(1), 4)"#,
        "sin(PI / 6)",
        "asin(1/2)",
    ] {
        let out = eval(src);
        let note = out.angles.as_deref().unwrap_or("");
        assert!(note.contains("radians"), "{src}: expected radians note, got {note:?}");
    }
    let mixed = eval(r#"sin(30) + sin(P("x")).at(1)"#);
    assert!(
        mixed.angles.as_deref().unwrap_or("").contains("mixed"),
        "expected mixed note, got {:?}",
        mixed.angles
    );
    assert!(eval("2 + 3").angles.is_none());
}

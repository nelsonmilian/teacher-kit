//! B3 batch 1 tests: equation exclusion entry gate, certified exact real roots,
//! exponential inequalities/equations, and periodic trig solutions in radians.
use math_engine_core::{roots::Sturm, Poly, Rational, Region, Value};
use math_engine_dsl::{model::try_eval, run};

fn eval(src: &str) -> math_engine_dsl::EvalOutcome {
    run(src, None, None).unwrap_or_else(|e| panic!("strict {src}: {e}"))
}

fn eval_model(src: &str) -> math_engine_dsl::model::ModelOutcome {
    try_eval(src).unwrap_or_else(|e| panic!("model {src}: {e}"))
}

fn refused(src: &str) {
    assert!(
        try_eval(src).is_err(),
        "expected refusal for {src}, got {:?}",
        try_eval(src)
    );
}

#[test]
fn entry_gate_equation_preserves_exclusions_and_refuses_hole_substitution() {
    for src in [
        r#"Equation(P("x"), P("a^2-1")/P("a-1"))"#,
        r#"Equation(P("a^2-1")/P("a-1"), P("x"))"#,
        r#"Equation(P("x"), P("a^2-1")/P("a-1")).solvedFor("x")"#,
    ] {
        let out = eval(src);
        let conds = out.value.conditions();
        assert!(
            conds.iter().any(|c| c == "a ≠ 1"),
            "{src}: expected a ≠ 1 in {conds:?}"
        );
    }

    for bad in [
        r#"Equation(P("x"), P("a^2-1")/P("a-1")).at(record("a", 1))"#,
        r#"Equation(P("x"), P("a^2-1")/P("a-1")).at(1)"#,
        r#"Equation(P("x"), P("a^2-1")/P("a-1")).subs(a, 1)"#,
        r#"Equation(P("x"), P("a^2-1")/P("a-1")).solvedFor("x").at(record("a", 1))"#,
        r#"Equation(P("a^2-1")/P("a-1"), P("x")).at(record("a", 1))"#,
    ] {
        refused(bad);
    }

    let ok_sub = eval(r#"Equation(P("x"), P("a^2-1")/P("a-1")).at(record("a", 2))"#);
    assert_eq!(ok_sub.value.to_string(), "x = 3");
    let ok_scalar = eval(r#"Equation(P("x"), P("a^2-1")/P("a-1")).at(2)"#);
    assert_eq!(ok_scalar.value.to_string(), "x = 3");

    // Additional cancelled rational expressions with varied letters.
    for (src, excl, bad_sub, good_sub, expected) in [
        (
            r#"Equation(P("y"), P("t^2-9")/P("t+3"))"#,
            "t ≠ -3",
            r#"Equation(P("y"), P("t^2-9")/P("t+3")).at(record("t", -3))"#,
            r#"Equation(P("y"), P("t^2-9")/P("t+3")).at(record("t", 1))"#,
            "y = -2",
        ),
        (
            r#"Equation(P("z"), P("m^2-4*m+4")/P("m-2"))"#,
            "m ≠ 2",
            r#"Equation(P("z"), P("m^2-4*m+4")/P("m-2")).at(2)"#,
            r#"Equation(P("z"), P("m^2-4*m+4")/P("m-2")).at(5)"#,
            "z = 3",
        ),
    ] {
        let out = eval(src);
        assert!(
            out.value.conditions().iter().any(|c| c == excl),
            "{src}: expected {excl} in {:?}",
            out.value.conditions()
        );
        refused(bad_sub);
        assert_eq!(eval(good_sub).value.to_string(), expected);
    }
}

#[test]
fn b3_1_exact_real_roots_inequalities_shifts_family_and_completeness() {
    // p = x^3 - 3x + 1: three ordered algebraic roots in (-2,-1), (0,1), (1,2).
    let p = Poly::new(
        'x',
        vec![
            Rational::from_i64(1),
            Rational::from_i64(-3),
            Rational::zero(),
            Rational::from_i64(1),
        ],
    );
    let sturm = Sturm::new(&p).unwrap();
    let brackets = sturm.isolate_all_certified().unwrap();
    let expected = [(-2, -1), (0, 1), (1, 2)];
    assert_eq!(brackets.len(), 3);
    for ((lo, hi), (elo, ehi)) in brackets.iter().zip(expected.iter()) {
        assert_eq!(*lo, Rational::from_i64(*elo));
        assert_eq!(*hi, Rational::from_i64(*ehi));
    }

    for src in [r#"solve(P("x^3 - 3x + 1"))"#, "x^3 - 3x + 1 = 0"] {
        let out = eval_model(src);
        let Value::Set(roots) = out.value else {
            panic!("{src}: expected set, got {:?}", out.value);
        };
        assert_eq!(roots.len(), 3);
        for (r, (elo, ehi)) in roots.iter().zip(expected.iter()) {
            let Value::RealRoot(rr) = r else {
                panic!("{src}: expected RealRoot, got {r:?}");
            };
            assert_eq!(rr.poly(), &p);
            assert_eq!(rr.low(), &Rational::from_i64(*elo));
            assert_eq!(rr.high(), &Rational::from_i64(*ehi));
        }
    }

    // p > 0 gives (α, β) ∪ (γ, ∞).
    for src in [r#"P("x^3 - 3x + 1").where(">", 0)"#, "x^3 - 3x + 1 > 0"] {
        let out = eval_model(src);
        let Value::Region(reg) = out.value else {
            panic!("{src}: expected region, got {:?}", out.value);
        };
        assert!(!reg.contains(&Value::Rational(Rational::from_i64(-2))).unwrap());
        assert!(reg.contains(&Value::Rational(Rational::from_i64(0))).unwrap());
        assert!(!reg.contains(&Value::Rational(Rational::from_i64(1))).unwrap());
        assert!(reg.contains(&Value::Rational(Rational::from_i64(2))).unwrap());
        let formatted = reg.format(false);
        assert!(formatted.contains("∪") && formatted.contains("∞)"), "{formatted}");
    }

    // Shifted p(x - h) for integer h shifts all roots by h.
    for h in [-3i64, 2, 5] {
        let shifted = eval(&format!(
            r#"let p = P("x^3 - 3x + 1")
let q = p.at(P("x") - ({h}))
solve(q)"#
        ))
        .value;
        let mapped = eval(&format!(
            r#"map(solve(P("x^3 - 3x + 1")), "r", r + ({h}))"#
        ))
        .value;
        let (Value::Set(s_roots), Value::List(m_roots)) = (shifted, mapped) else {
            panic!("expected set/list for h={h}");
        };
        assert_eq!(s_roots.len(), 3);
        assert_eq!(m_roots.len(), 3);
        for ((sr, mr), (elo, ehi)) in s_roots.iter().zip(m_roots.iter()).zip(expected.iter()) {
            let Value::RealRoot(srr) = sr else { panic!("expected RealRoot") };
            assert_eq!(srr.low(), &Rational::from_i64(elo + h));
            assert_eq!(srr.high(), &Rational::from_i64(ehi + h));
            assert_eq!(math_engine_core::approx::compare(sr, mr).unwrap(), std::cmp::Ordering::Equal);
        }
    }

    // Family x^3 - 3x + c for c = -2, 2, 3.
    assert_eq!(
        eval(r#"solve(P("x^3 - 3x - 2"))"#).value,
        eval("set(-1, 2)").value
    );
    assert_eq!(
        eval(r#"solve(P("x^3 - 3x + 2"))"#).value,
        eval("set(-2, 1)").value
    );
    let c3 = eval(r#"solve(P("x^3 - 3x + 3"))"#).value;
    let Value::Set(c3_roots) = c3 else { panic!("expected set") };
    assert_eq!(c3_roots.len(), 1);
    let Value::RealRoot(r3) = &c3_roots[0] else { panic!("expected RealRoot") };
    assert_eq!(r3.low(), &Rational::from_i64(-3));
    assert_eq!(r3.high(), &Rational::from_i64(-2));

    // Repeated irrational roots deduplicate to 3 distinct roots.
    let sq = eval(r#"solve(P("x^3 - 3x + 1")^2)"#).value;
    let Value::Set(sq_roots) = sq else { panic!("expected set") };
    assert_eq!(sq_roots.len(), 3);

    // (x^3 - 3x + 1)^2 > 0 is positive everywhere except the 3 roots.
    let Value::Region(sq_reg) = eval(r#"(P("x^3 - 3x + 1")^2).where(">", 0)"#).value else {
        panic!("expected region");
    };
    assert!(sq_reg.contains(&Value::Rational(Rational::from_i64(0))).unwrap());
    assert!(!sq_reg.contains(&sq_roots[0]).unwrap());
    assert!(!sq_reg.contains(&sq_roots[1]).unwrap());
    assert!(!sq_reg.contains(&sq_roots[2]).unwrap());

    // Uncertified completeness above degree 16 refuses.
    refused(r#"solve(P("x^17 - 3x + 1"))"#);
}

#[test]
fn b3_2_exponential_inequalities_and_equations() {
    assert_eq!(eval_model("2^x > 8").value.to_string(), "(3, ∞)");
    assert_eq!(eval_model("(1/2)^x >= 8").value.to_string(), "(-∞, -3]");
    assert_eq!(eval_model("2^x <= 0").value.to_string(), "∅");
    assert_eq!(eval_model("2^x > 0").value.to_string(), "(-∞, ∞)");
    assert_eq!(eval_model("1^x = 1").value.to_string(), "(-∞, ∞)");
    assert!(matches!(eval_model("1^x = 2").value, Value::Set(ref v) if v.is_empty()));
    assert_eq!(eval_model("2^x = 8").value, eval("set(3)").value);
    assert_eq!(eval_model("(1/3)^(2x + 1) <= 9").value.to_string(), "[-3/2, ∞)");
    assert_eq!(eval_model("4^x > 8^(x - 1)").value.to_string(), "(-∞, 3)");

    let Value::Region(log_reg) = eval_model("2^x > 5").value else {
        panic!("expected region");
    };
    assert!(!log_reg.contains(&Value::Rational(Rational::from_i64(2))).unwrap());
    assert!(log_reg.contains(&Value::Rational(Rational::from_i64(3))).unwrap());
    assert!(log_reg.format(false).contains("ln(5)"), "{log_reg:?}");

    // Strict DSL paths match too.
    assert_eq!(
        eval(r#"solve_ineq(2^P("x"), 8, ">")"#).value,
        Region::parse_text("(3, ∞)", Some('x')).map(Value::Region).unwrap()
    );
    assert_eq!(
        eval(r#"solve(Equation(1^P("x"), 1))"#).value.to_string(),
        "(-∞, ∞)"
    );

    // Nonpositive bases refused in real monotonicity solver.
    for bad in [
        "(-2)^x > 8",
        "0^x > 1",
        "(-2)^x = 8",
        r#"solve_ineq((-1/2)^P("x"), 4, ">=")"#,
    ] {
        refused(bad);
    }
}

#[test]
fn b3_3_periodic_trig_equations_within_and_mixed_angle_refusal() {
    let s_half = eval_model("sin(x) = 1/2");
    assert_eq!(s_half.value.to_string(), "π/6 + 2πk, 5π/6 + 2πk");
    assert!(s_half.value.conditions().iter().any(|c| c == "k ∈ ℤ"));
    assert_eq!(
        eval_model(r#"solve(sin(x) = 1/2).within(0, 2*PI, "[]")"#).value,
        eval("set(PI/6, 5*PI/6)").value
    );

    let s_zero = eval_model("sin(x) = 0");
    assert_eq!(s_zero.value.to_string(), "πk");
    assert!(s_zero.value.conditions().iter().any(|c| c == "k ∈ ℤ"));
    assert_eq!(
        eval_model(r#"solve(sin(x) = 0).within(0, 2*PI, "[]")"#).value,
        eval("set(0, PI, 2*PI)").value
    );

    let s_two = eval_model("sin(x) = 2");
    assert_eq!(s_two.value.to_string(), "{}");
    assert_eq!(
        eval_model(r#"solve(sin(x) = 2).within(0, 2*PI, "[]")"#).value.to_string(),
        "{}"
    );

    let t_zero = eval_model("tan(x) = 0");
    assert_eq!(t_zero.value.to_string(), "πk");
    let t_conds = t_zero.value.conditions();
    assert!(t_conds.iter().any(|c| c == "k ∈ ℤ"), "{t_conds:?}");
    assert!(t_conds.iter().any(|c| c.contains("x ≠") && c.contains("π/2")), "{t_conds:?}");
    assert_eq!(
        eval_model(r#"solve(tan(x) = 0).within(0, 2*PI, "[]")"#).value,
        eval("set(0, PI, 2*PI)").value
    );

    assert_eq!(eval_model("cos(x) = 1/2").value.to_string(), "π/3 + 2πk, 5π/3 + 2πk");
    assert_eq!(
        eval_model(r#"solve(sin(2x) = 1/2).within(0, 2*PI)"#).value,
        eval("set(PI/12, 5*PI/12, 13*PI/12, 17*PI/12)").value
    );
    assert_eq!(
        eval_model(r#"solve(sin(x - PI/4) = 1/2).within(0, 2*PI)"#).value,
        eval("set(5*PI/12, 13*PI/12)").value
    );

    // Mixed angle conventions refused without explicit conversion.
    for bad in [
        "sin(x) = sin(30)",
        r#"solve(Equation(sin(P("x")), sin(30)))"#,
        r#"Equation(sin(P("x")), sin(30))"#,
    ] {
        let err = try_eval(bad).unwrap_err().to_string();
        assert!(err.contains("Mixed angle conventions"), "{bad}: got {err}");
    }
    // Explicit conversion and radians succeed.
    assert_eq!(
        eval_model("sin(x) = sin(degrees(30))").value.to_string(),
        "π/6 + 2πk, 5π/6 + 2πk"
    );
    assert_eq!(
        eval_model("sin(x) = sin(degrees(0))").value.to_string(),
        "πk"
    );
    assert_eq!(
        eval_model("sin(x) = sin(PI/6)").value.to_string(),
        "π/6 + 2πk, 5π/6 + 2πk"
    );
}

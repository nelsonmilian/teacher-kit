//! Public programs for the same numbers and roots used by the JavaScript checker.
use math_engine_dsl::run;
use math_engine_core::Value;

fn value(source: &str) -> Value {
    run(source, None, None).unwrap_or_else(|e| panic!("{source}: {e}")).value
}

fn check(source: &str) {
    assert_eq!(value(source), Value::Bool(true), "{source}");
}

fn reject(source: &str) {
    assert!(run(source, None, None).is_err(), "accepted {source}");
}

#[test]
fn pi_products_keep_exact_coefficients() {
    for s in [
        "PI * PI == PI^2",
        "(PI + 1)^2 - PI^2 == 2*PI + 1",
        "PI^3 / PI^2 == PI",
        "PI^-1 * PI == 1",
        "(PI * sqrt(2))^2 == 2 * PI^2",
        "PI^0 == 1",
        "1 / (1+PI) * (1+PI) == 1",
        "sin((PI^2 / PI) / 6) == 1/2",
    ] {
        check(s);
    }
}

#[test]
fn log_identities_are_exact() {
    for s in [
        "ln(8)/ln(2) == 3",
        "ln(12) - ln(3) == 2 * ln(2)",
        "ln(1) == 0",
        "ln(1/9) == -2 * ln(3)",
        "log(8, 2) == 3",
        "log(1000, 10) == 3",
        "log(3, 10) * ln(10) == ln(3)",
        "log(2, 1/2) == -1",
        "ln(sqrt(3)) == ln(3)/2",
        "ln(E^3) == 3",
        "ln(PI^2) == 2*ln(PI)",
        "ln(E/PI) == 1-ln(PI)",
        "ln(PI^-2) == -2*ln(PI)",
        "exp(ln(15) - ln(3)) == 5",
        "exp(2) == E^2",
        "exp(1/2)^2 == E",
        "(E+PI)^2 == E^2 + 2*E*PI + PI^2",
    ] {
        check(s);
    }
}

#[test]
fn roots_are_numbers_and_can_be_substituted() {
    for s in [
        "root(16,3) == 2 * root(2,3)",
        "root(-2,3) == -root(2,3)",
        "root(1/2,3)^3 == 1/2",
        "root(2,3) * root(4,3) == 2",
        "2^(2/3) == root(4,3)",
        "(-2)^(-1/3) * root(2,3) == -1",
        "root(4,4) == sqrt(2)",
        "root(2,3)^6 == 4",
        "solve(P(1,0,0,-2)) == set(root(2,3))",
        "solve(P(2,0,0,3)) == set(-root(3/2,3))",
        "solve(P(1,0,0,0,-2)) == set(-root(2,4), root(2,4))",
        "solve(P(1,0,0,0,2)) == set()",
        "let p = P(1,0,0,-2)\npoly_eval(p, root(2,3)) == 0",
    ] {
        check(s);
    }
}

#[test]
fn imaginary_roots_are_full_complex_numbers() {
    for s in [
        "solve_complex(P(1,0,2)) == set(-I*sqrt(2), I*sqrt(2))",
        "solve_complex(P(-1,2,-3)) == set(1 - I*sqrt(2), 1 + I*sqrt(2))",
        "solve_complex(P(1,1,1)) == set((-1+I*sqrt(3))/2,(-1-I*sqrt(3))/2)",
        "solve(P(1,0,2)) == set()",
        "Complex(1,sqrt(2)) == 1+I*sqrt(2)",
        "abs(1+I*sqrt(2)) == sqrt(3)",
        "let z = 1 + I*sqrt(2)\nz * conj(z) == 3",
        "let z = 1 + I*sqrt(2)\nre(z) == z.re && im(z) == z.im && z.im == sqrt(2)",
        "let z = 1 + I*sqrt(2)\nz / z == 1",
        "poly_eval(P(1,0,2), I*sqrt(2)) == 0",
        "let u = root(2,3)\nsolve_complex(P(1,0,0,-2)) == set(u,u*(-1+I*sqrt(3))/2,u*(-1-I*sqrt(3))/2)",
        "solve_complex(P(1,0,0,0,-16)) == set(2,-2,2*I,-2*I)",
    ] {
        check(s);
    }
}

#[test]
fn exact_results_round_only_on_request() {
    for s in [
        "round(PI^2, 8) == 9.8696044",
        "round(E, 12) == 2.718281828459",
        "round(ln(2), 12) == 0.69314718056",
        "round(log(5, 3), 8) == 1.46497352",
        "floor(PI^2) == 9",
        "ceil(-root(2,3)) == -1",
        "ln(1/3) < -1",
        "round(exp(1/2), 7) == 1.6487213",
        "round(ln(PI), 8) == 1.14472989",
        "root(2,3) > 1.2599",
        "abs(PI-E) == PI-E",
        "E^2 < PI^2",
        "ln(2) != 0.693147180559945309417232121458",
    ] {
        check(s);
    }
}

#[test]
fn zero_exponents_distinguish_arithmetic_from_the_binomial_empty_product() {
    for source in ["0^0", "(PI-PI)^0", "(ln(8)-3*ln(2))^0", "Complex(0,0)^0", "0^(0/2)"] {
        reject(source);
    }
    for source in [
        "(-1)^0 == 1",
        "PI^0 == 1",
        "I^0 == 1",
        "sqrt(2)^0 == 1",
        "0^(1/3) == 0",
        "binomial_pmf(5,0,0) == 1",
        "binomial_pmf(5,5,1) == 1",
    ] {
        check(source);
    }
}

#[test]
fn domains_and_work_are_bounded() {
    for s in [
        "log(1,1)",
        "log(3,0)",
        "log(1,-1)",
        "ln(0)",
        "ln(-1)",
        "ln(I)",
        "ln(-E)",
        "root(-2,4)",
        "root(0,0)",
        "root(4,65)",
        "0^(-1/3)",
        "1 / (ln(8) - 3*ln(2))",
        "0 / (E-E)",
        "1 / (PI^2-PI*PI)",
        "1 / ((I*sqrt(2))^2+2)",
        "round(I*sqrt(2),2)",
        "I*sqrt(2) < 3",
        r#"solve(P("x^17 - 3x + 1"))"#,
        "solve_complex(P(1,0,-3,1))",
        "let E = 2\nE",
        "(E+PI)^10000",
        "PI^2147483647",
    ] {
        reject(s);
    }
}

#[test]
fn answer_keys_accept_equivalent_notation_and_reject_different_values() {
    for (source, good, bad) in [
        (
            "PI^2",
            vec!["π²", "π^2", r"\(\pi^{2}\)"],
            vec!["π", "π^3", "9.8696044", "π^20", "1π²", "π ²", "2π²/2", r"\frac{2\pi^2}{2}"],
        ),
        ("1/PI", vec!["1/π", r"\frac{1}{\pi}"], vec!["π", r"\frac{2}{2\pi}"]),
        ("sqrt(3+2*sqrt(2))", vec!["1+√2"], vec!["√(3+2√2)", "1-√2"]),
        ("ln(2/5)", vec!["ln(0.4)", r"\ln 0.4"], vec!["ln(0.04)", r"\ln 0.4^2"]),
        ("log(8,3)", vec![r"3\log_{3} 2"], vec![r"3\log_{2} 3"]),
        (
            "root(2,3)",
            vec!["∛2", r"\sqrt[3]{2}", "2^(1/3)", r"2^{\frac{1}{3}}"],
            vec!["√2", "∛3", "1.26", "2^1/3", "2^(1/0)"],
        ),
        ("sqrt(6)", vec!["√6"], vec!["√2√3", r"\sqrt{2}\sqrt{3}"]),
        ("ln(12)", vec!["ln(12)", r"\ln 12"], vec!["ln(2)", "ln(1)2", "1.07918"]),
        ("ln(2)^2", vec![r"\ln^{2} 2", "ln(2)^2"], vec!["ln(4)", "ln(22)", r"\ln 2^2"]),
        (
            "solve_complex(P(1,0,2))",
            vec!["-i√2, i√2", r"i\sqrt{2}, -i\sqrt{2}", "√2i, -√2i", "±i√2", r"\pm i\sqrt{2}"],
            vec!["i√2", "-√2, √2", "i√2, i√2", "±√2", "±i√2, i√2", r"\pmi\sqrt{2}"],
        ),
        ("solve_complex(P(1,-2,3))", vec!["1 ± i√2"], vec!["±1 + i√2", "1 ± i√3"]),
        ("solve(P(1,0,-2))", vec!["±√2", r"\pm \sqrt{2}"], vec!["√2", "±±√2"]),
        ("log(5,3)", vec![r"\log_{3} 5", r"\frac{\ln 5}{\ln 3}"], vec![r"\log_{5} 3", "1.465"]),
    ] {
        let result = value(source);
        for text in good {
            assert!(result.matches_answer(text, None, None).unwrap_or(false), "{source} rejected {text}");
        }
        for text in bad {
            assert!(!result.matches_answer(text, None, None).unwrap_or(false), "{source} accepted {text}");
        }
    }
}

#[test]
fn displays_round_trip() {
    for source in [
        "E",
        "ln(2)",
        "PI^2",
        "E+PI",
        "(E+PI)^2",
        "root(2,3)",
        "ln(8)/ln(5)",
        "solve_complex(P(1,1,1))",
        "solve_complex(P(1,0,0,-2))",
        "1/(1+PI)",
        "PI*sqrt(2)",
    ] {
        let r = value(source);
        for text in [r.format_as(None).unwrap(), r.format_latex(None).unwrap()] {
            assert!(r.matches_answer(&text, None, None).unwrap_or(false), "{source}: {text}");
        }
    }
}

#[test]
fn sparse_higher_degree_polynomials_give_all_roots_in_order() {
    check("solve(P(1,0,-5,0,6)) == set(-sqrt(2),sqrt(2),-sqrt(3),sqrt(3))");
    check("solve(P(1,0,0,-5,0,0,6)) == set(root(2,3),root(3,3))");
    check("solve(P(1,0,0,0,0,2)) == set(-root(2,5))");
    check("solve_complex(P(1,0,0,0,1)) == set((1+I)/sqrt(2),(-1+I)/sqrt(2),(1-I)/sqrt(2),(-1-I)/sqrt(2))");
    // (x+5)(x-1)(x²+2) has both real and imaginary solutions.
    assert_eq!(
        value("solve_complex(P(1,4,-3,8,-10))").format_as(None).unwrap().replace('·', ""),
        "-5, 1, -i√2, i√2"
    );
    reject("solve_complex(P(1,0,0,0,0,0,0,-2))");
}

#[test]
fn nested_roots_have_real_domains_and_exact_squares() {
    assert_eq!(value("sqrt(3-2*sqrt(2))"), value("sqrt(2)-1"));
    assert_eq!(value("sqrt(2+sqrt(3))"), value("(sqrt(6)+sqrt(2))/2"));
    assert_eq!(value("exp(-ln(PI))"), value("1/PI"));
    check("(sqrt(2)+sqrt(3)+sqrt(5))^(-1) == (3*sqrt(2)+2*sqrt(3)-sqrt(30))/12");
    for source in [
        "sqrt(5+sqrt(5))^2 == 5+sqrt(5)",
        "sqrt(3-2*sqrt(2)) == sqrt(2)-1",
        "sqrt(2+sqrt(2)) * sqrt(2-sqrt(2)) == sqrt(2)",
        "1/(sqrt(2)+sqrt(3)+sqrt(5))*(sqrt(2)+sqrt(3)+sqrt(5)) == 1",
        "sqrt(PI+E)^2 == PI+E",
        "round(sqrt(5-sqrt(5)),6) == 1.662508",
    ] {
        check(source);
    }
    for source in ["sqrt(1-sqrt(2))", "sqrt(I+2)", "1/(sqrt(3-2*sqrt(2))-(sqrt(2)-1))"] {
        reject(source);
    }
}

#[test]
fn special_angles_include_multiples_of_three_degrees_and_half_angles() {
    for source in [
        "sin(18) == (sqrt(5)-1)/4",
        "cos(36) == (1+sqrt(5))/4",
        "tan(22.5) == sqrt(2)-1",
        "sin(7.5) == sqrt(8 - 2*sqrt(2) - 2*sqrt(6))/4",
        "sin(PI/10) == sin(18)",
        "sin(-18) == -sin(18)",
        "sin(360*10^60 + 30) == 1/2",
        "cos(3/4 - 360*10^60) == cos(3/4)",
        "tan(-45 - 360*10^60) == -1",
        "sin(-3/4) == -sin(3/4)",
        "cos(72) == sin(18)",
        "tan(36) == sqrt(5-2*sqrt(5))",
        "sin(3)^2 + cos(3)^2 == 1",
        "sin(0.75)^2 + cos(0.75)^2 == 1",
        "sin(18) * csc(18) == 1",
        "cos(7.5) * sec(7.5) == 1",
        "tan(3) * cot(3) == 1",
        "tan(18) == sqrt(25-10*sqrt(5))/5",
        "asin(sin(18)) == PI/10",
        "acos(cos(36)) == PI/5",
        "atan(tan(22.5)) == PI/8",
        "atan(tan(135)) == -PI/4",
        "asin(sin(162)) == PI/10",
        "cos(360 + 3/4) == cos(3/4)",
        "round(sin(3/4),7) == 0.0130896",
    ] {
        check(source);
    }
    for source in ["tan(90)", "sec(-90)", "csc(0)", "cot(180)", "sin(17)", "cos(1/3)", "asin(2)"] {
        reject(source);
    }
}

#[test]
fn binomial_solver_covers_the_fifth_roots_without_losing_a_branch() {
    let Value::Set(roots) = value("solve_complex(P(1,0,0,0,0,-2))") else { panic!() };
    assert_eq!(roots.len(), 5);
    for r in roots {
        let n = math_engine_core::Exact::from_value(&r).unwrap().pow(5).unwrap().into_value();
        assert_eq!(math_engine_core::approx::compare(&n, &value("2")).unwrap(), std::cmp::Ordering::Equal);
    }
}

#[test]
fn symbolic_wire_factors_are_lossless_for_the_javascript_reader() {
    let x = value("root(18446744073709551557,3)");
    let wire = serde_json::to_string(&x).unwrap();
    assert!(wire.contains("\"18446744073709551557\""), "{wire}");
    assert_eq!(serde_json::from_str::<Value>(&wire).unwrap(), x);
}

#[test]
fn exact_quotients_cancel_powers_and_preserve_signs() {
    assert_eq!(value("re(1 + I/ln(2))"), value("1"));
    assert_eq!(value("ln(2)/ln(2)^2"), value("1/ln(2)"));
    assert_eq!(value("log(9,4)"), value("log(3,2)"));
    assert_eq!(value("log(1/3,1/2)"), value("log(3,2)"));
    for s in [
        "ln(re(1+I/ln(2))) == 0",
        "1/(I*ln(2)) == -I/ln(2)",
        "sqrt(1/ln(2))^2 == 1/ln(2)",
        "2^(257/3) == 2^85 * root(4,3)",
        "(-2)^(-257/3) * (-2)^(257/3) == 1",
        "E^(-256)*PI^(-256) > 0",
        "E^(-256)*PI^(-256) + E^(-256)*PI^(-255) > 0",
        "exp(ln(2)*3 + ln(3)) == 24",
    ] {
        check(s);
    }
}

#[test]
fn irrational_targets_of_a_quadratic_in_x_squared() {
    check("solve(P(1,0,5,0,5)) == set()");
    let Value::Set(v) = value("solve(P(1,0,-5,0,5))") else { panic!() };
    assert_eq!(v.len(), 4);
    for root in v {
        let r = math_engine_core::Exact::from_value(&root).unwrap();
        let sq = r.pow(2).unwrap();
        let result = sq.pow(2).unwrap().add(&sq.scale(&math_engine_core::Rational::from_i64(-5)).unwrap()).unwrap();
        assert_eq!(result.into_value(), value("-5"));
    }
}

#[test]
fn bounds_do_not_turn_close_numbers_into_exact_answers() {
    for s in [
        "ln(2) > 0.69314718055994530941723212145817656807550013436025525412067",
        "ln(2) < 0.69314718055994530941723212145817656807550013436025525412069",
        "E < 2.71828182845904523536028747135266249775724709369996",
        "PI^2 > 9.86960440108935861883449099987615113531369940724079",
        "sin(18) != 0.30901699437494742410229341718281905886",
    ] {
        check(s);
    }
    reject("asin(0.30901699437494742410229341718281905886)");
}

#[test]
fn square_roots_cancel_before_a_large_radicand_can_overflow() {
    for s in [
        "1/sqrt(18446744073709551557) > 0",
        "sqrt(18446744073709551557)^2 == 18446744073709551557",
        "sqrt(18446744073709551557) * (1/sqrt(18446744073709551557)) == 1",
        "sqrt(2*4294967291) * sqrt(3*4294967291) == 4294967291*sqrt(6)",
    ] {
        check(s);
    }
}

#[test]
fn check_the_numbers_in_explanations_as_well_as_in_keys() {
    use math_engine_dsl::steps::typed_wrong;
    for line in [
        r"\(\pi^2 = 9.87\)",
        r"\(π² = 9.87\)",
        r"\(\pi = 3.14\)",
        r"\(\sqrt[3]{2} = 1.26\)",
        r"\(∛8 = 3\)",
        r"\(\sqrt[4]{16} = 8\)",
        r"\(\frac{\ln 8}{\ln 2} = 4\)",
        r"\(\ln(8)/\ln(2) = 4\)",
        r"\(\log_{2} 8 = 4\)",
        r"\(\ln 1 = 3\)",
        r"\(0^0 = 1\)",
        r"\((3-3)^0 = 1\)",
    ] {
        assert_eq!(typed_wrong(line, None).len(), 1, "missed {line}");
    }
    for line in [
        r"\(\pi^2 = \pi \times \pi\)",
        r"\(\pi^2 \approx 9.87\)",
        r"\(3^0 = 1\)",
        r"\(0^3 = 0\)",
        r"\(x^0 = 1\)",
        r"\(\sqrt[3]{2}=2^{1/3}\)",
        r"\(∛8 = 2\)",
        r"\(\sqrt[3]{-8} = -2\)",
        r"\(\log_{2} 8 = 3\)",
        r"\(\frac{\ln 8}{\ln 2} = 3\)",
        r"\(\ln(8)/\ln(2) = 3\)",
        r"\(\log_{100} 10 = \frac{1}{2}\)",
        r"\(\ln x = 5\)",
        r"\(\sqrt[3]{x}=3\)",
        r"\(\ln 2^2 = \ln 4\)",
        r"\(i^2 = 25\)",
        r"\(x^2=2\)",
    ] {
        assert!(typed_wrong(line, None).is_empty(), "flagged {line}");
    }
}

#[test]
fn exact_keys_round_trip_in_sets_and_longer_worked_answers() {
    let two = value("solve_complex(P(1,0,2))");
    assert!(two.matches_answer("-i√2,i√2", None, None).unwrap());
    assert!(!two.matches_answer("-i√2,i√2,i√2", None, None).unwrap());
    let set = value("set(1000,2000)");
    assert!(set.matches_answer("1,000, 2,000", None, None).unwrap());
    assert!(set.matches_answer("1,000,2,000", None, None).unwrap());
    let pair = value("solve(P(1,-1,0))");
    assert!(pair.matches_answer("1,0", None, None).unwrap());
    assert!(!pair.matches_answer("1,000", None, None).unwrap());
    let three = value("solve(P(1,0,-2,0))");
    assert!(three.matches_answer("0,±√2", None, None).unwrap());
    assert!(three.matches_answer("±√2,0", None, None).unwrap());
    assert!(!three.matches_answer("±√2,±0", None, None).unwrap());
    for source in ["tan(2.25)", "sec(1.5)", "root(1+sqrt(2),3)^2"] {
        let result = value(source);
        let printed = result.format_latex(None).unwrap();
        assert!(result.matches_answer(&printed, None, None).unwrap(), "{source}");
        assert!(!result.matches_answer(&(printed + "+1"), None, None).unwrap());
    }
}

#[test]
fn power_equations_also_handle_nonrational_targets() {
    check("let u = sqrt(3)\nsolve_complex(P(1,0,1,0,1)) == set((-1-I*u)/2,(-1+I*u)/2,(1-I*u)/2,(1+I*u)/2)");
    check("solve(P(1,0,1,0,1)) == set()");
    check("let a=(1+sqrt(5))/2\nsolve(P(1,0,0,-1,0,0,-1)) == set(root(a,3),root(1-a,3))");
    for (p, count) in [
        ("P(1,0,1,0,2)", 4),
        ("P(1,0,-1,0,1)", 4),
        ("P(1,0,0,-1,0,0,-1)", 6),
        ("P(1,0,0,-2,0,0,2)", 6),
        ("P(1,0,0,2,0,0,2)", 6),
        ("P(1,0,0,0,1,0,0,0,1)", 8),
        ("P(1,0,0,0,-3,0,0,0,1)", 8),
        ("P(1,0,0,-5,0,0,8,0,0,-4)", 6),
        ("P(1,1,1,1,1)", 4),
        ("P(1,-1,1,-1,1)", 4),
    ] {
        let Value::Set(items) = value(&format!("solve_complex({p})")) else { panic!() };
        assert_eq!(items.len(), count);
        let Value::Poly(poly) = value(p) else { panic!() };
        for item in items {
            let z = math_engine_core::Exact::from_value(&item).unwrap();
            let mut result = math_engine_core::Exact::rational(math_engine_core::Rational::zero());
            for c in poly.coeffs.iter().rev() {
                result = result.mul(&z).unwrap().add(&math_engine_core::Exact::rational(c.clone())).unwrap();
            }
            assert_eq!(result.into_value(), value("0"), "{p} at {item}");
        }
    }
}

#[test]
fn a_real_equation_can_have_no_roots_even_if_the_substitution_has_a_root() {
    // y³ + y + 1 is strictly increasing, with its only zero below 0.
    // No real x satisfies x² = y there.
    let empty = value("solve(P(1,0,0,0,1,0,1))");
    assert_eq!(empty, value("set()"));
    assert_eq!(empty.format_as(None).unwrap(), "∅");
    assert_eq!(empty.format_latex(None).unwrap(), r"\emptyset");
    for key in ["∅", r"\emptyset", "{}", r"\varnothing"] {
        assert!(empty.matches_answer(key, None, None).unwrap());
    }
    for key in ["", "   ", "0", "{0}"] {
        assert!(!empty.matches_answer(key, None, None).unwrap());
    }
    check("solve(P(3,0,6,0,6,0,4)) == set()");
    check("solve(P(-3,0,-5,0,4,0,-4)) == set()");
    check("solve(P(1,0,0,0,1,0,1)*P(1,-3)) == set(3)");
    check("len(solve(P(1,0,0,0,1,0,-1))) == 2");
    reject("solve_complex(P(1,0,0,0,1,0,-1))");
    reject("solve_complex(P(1,0,0,0,1,0,1))");
}

#[test]
fn a_shared_root_counts_once_even_when_the_two_factors_write_it_differently() {
    // The two quadratic roots also occur as fourth or sixth degree roots.
    let square = "P(1,-2,-7,12,7,-2,-1)";
    let cube = "P(1,-2,-1)*P(1,0,0,-14,0,0,-1)";
    check(&format!("solve({square}) == set(-1-sqrt(2),1-sqrt(2),-1+sqrt(2),1+sqrt(2))"));
    for (p, re, all) in [(square, 4, 4), (cube, 2, 6)] {
        check(&format!("len(solve({p})) == {re}"));
        check(&format!("len(solve_complex({p})) == {all}"));
    }
    check(&format!("solve({cube}) == set(1-sqrt(2),1+sqrt(2))"));
    check("root(7+5*sqrt(2),3) == 1+sqrt(2)");
    check("root(7-5*sqrt(2),3) == 1-sqrt(2)");
    check("root(7+5*sqrt(2),3)^2 == 3+2*sqrt(2)");
    check("root(7+5*sqrt(2),3) != -1-sqrt(2)");
    check("root(7+5*sqrt(2),3) < 1+sqrt(2)+1/10^45");
    check("len(set(I*root(7+5*sqrt(2),3),I*(1+sqrt(2)))) == 1");
    reject("1 / (root(7+5*sqrt(2),3) - 1 - sqrt(2))");
}

#[test]
fn solve_products_with_no_rational_roots_and_check_the_remaining_factor() {
    check("P(2,1,-1)/2 == P(1,1/2,-1/2)");
    reject("P(1,2)/0");
    reject("P(1,0,-1)/P(1,-1) == P(1,1)");
    reject("P(1,0,-1)/P(1,-1) != P(1,1)");
    check("P(1,0,-1).quotient(P(1,-1)) == P(1,1)");
    check("(P(1,0,-1)/P(1,-1)).eq(P(1,1)) == false");
    check("(P(1,0,-1)/P(1,-1)).eq(P(1,0,-1).div(P(1,-1)))");
    reject("P(1,0,1)/P(1,-1)");
    check("solve(P(1,-1,-1,-2,-6)) == set((1-sqrt(13))/2,(1+sqrt(13))/2)");
    check("solve_complex(P(1,-1,-1,-2,-6)) == set((1-sqrt(13))/2,(1+sqrt(13))/2,-I*sqrt(2),I*sqrt(2))");
    check("solve(P(1,0,-2,-2,0,4)) == set(-sqrt(2),root(2,3),sqrt(2))");
    check("solve(P(2,1,-1)*P(3,0,-1)/2) == set(-1,1/2,-sqrt(3)/3,sqrt(3)/3)");
    check(
        "solve(P(2,1,-2)*P(3,-1,-3)/7) == set((-1-sqrt(17))/4,(-1+sqrt(17))/4,(1-sqrt(37))/6,(1+sqrt(37))/6)",
    );
    check("solve(P(1,0,0,-2)^2*P(1,0,0,-3)) == set(root(2,3),root(3,3))");
    check("solve(P(1,0,0,-2)*P(1,0,0,0,-3)) == set(root(2,3),root(3,4),-root(3,4))");
    check("solve(P(1,0,0,1,1)*P(1,-3)) == set(3)");
    check("solve(P(-1,0,0,-1,-1)) == set()");
    check("solve_complex(P(1,2,5,4,4)) == set((-1-I*sqrt(7))/2,(-1+I*sqrt(7))/2)");
    check("len(solve(P(1,0,-2)*P(1,0,-3,1))) == 5");
    check("len(solve(P(1,0,0,-1,-1))) == 2");
    for s in [
        "solve_complex(P(1,0,-2)*P(1,0,-3,1))",
        "solve_complex(P(1,0,0,1,1)*P(1,-3))",
        "solve_complex(P(1,0,0,1,0,0,1))",
        "solve_complex(P(1,0,0,-1,-1))",
        r#"solve(P("x^17 - 3x + 1"))"#,
    ] {
        reject(s);
    }
}

#[test]
fn real_roots_of_sums_and_products_keep_the_branch() {
    for s in [
        "let a=1+sqrt(2)\nroot(a,3)^3 == a",
        "let a=1-sqrt(2)\nroot(a,3) == -root(-a,3)",
        "let a=sqrt(5)+1\nroot(a,5)^7 == a * root(a,5)^2",
        "let a=sqrt(5)+1\nroot(a,4)^2 == sqrt(a)",
        "let a=sqrt(5)+1\nroot(a,3)^(-1) * root(a,3) == 1",
        "round(root(1+sqrt(2),3),5) == 1.3415",
        "E^ln(12) == 12",
        "E^(ln(2)-ln(3)) == 2/3",
        "sqrt(4294967291)*sqrt(4294967311)/sqrt(4294967291)==sqrt(4294967311)",
        "sqrt(4294967291/4294967311)^2 == 4294967291/4294967311",
    ] {
        check(s);
    }
    for s in ["root(1-sqrt(2),4)", "root(1+I,3)", "(-2)^ln(3)", "1/(root(PI+1,3)^3-PI-1)"] {
        reject(s);
    }
}

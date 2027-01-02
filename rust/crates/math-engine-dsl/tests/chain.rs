use math_engine_dsl::natural::{check_chain, ChainStatus::*};

#[test]
fn numbers_and_polynomial_rewrites_compare_exact_values() {
    for (start, steps) in [
        ("1 1/3 + 1 1/4", &["16/12 + 15/12", "31/12 = 2 7/12"][..]),
        ("2√8", &["√32", "4√2"]),
        ("π/2 + π/2", &["π"]),
        ("0.1 + 0.2 = 0.3", &["3/10"]),
        ("2(x+1)", &["x+x+2", "2x+2 = 2(x+1)"]),
        ("(x + 8)(x − 8)", &["x² − 8x + 8x − 64", "x² − 64"]),
        ("(x+y)(x-y)", &["x²-y²"]),
        ("x − x", &["0"]),
        ("9007199254740993 - 9007199254740992", &["1"]),
    ] {
        let report = check_chain(start, steps);
        assert_eq!(report.status, Equivalent, "{start}: {report:?}");
        assert_eq!(report.checked, steps.len());
    }
}

#[test]
fn compare_entire_real_solution_sets_including_endpoints_and_isolated_points() {
    for (start, steps) in [
        ("3(x - 1) = 2x + 5", &["3x-3=2x+5", "x=8"][..]),
        ("2x+5=53", &["2x=48", "x=(53−5)÷2=24"]),
        ("−7x − 8 = 41", &["−7x = 49", "x = 49 ÷ −7 = −7"]),
        ("−6x − 8 ≥ 16", &["−6x ≥ 24", "−4 ≥ x", "x ≤ −4"]),
        ("2x² = 4", &["x² = 2", "x² - 2 = 0"]),
        ("(x-1)²=0", &["x=1"]),
        ("x² > 1", &["(x−1)(x+1)>0"]),
        ("x²+1=0", &["x+1=x"]),
        ("x-x=0", &["x=x"]),
        ("x² ≤ 0", &["x = 0"]),
    ] {
        let report = check_chain(start, steps);
        assert!(report.ok, "{start}: {report:?}");
    }
}

#[test]
fn first_mismatch_wins_even_if_the_last_line_is_correct() {
    for (start, wrong) in [
        ("1/3", "0.3333333333333333"),
        ("1", "1 = 0 = 1"),
        ("1", "1=1=1=1=1=1=1=1=1=1=1=1=1=2"),
        ("2x+3", "2(x+3)"),
        ("x+1", "x+1+x*(x-1)"),
        ("x²=4", "x=2"),
        ("x=2", "x²=4"),
        ("2x=4", "0*x=0"),
        ("2x=4", "x=6/2=2"),
        ("−2x<6", "x<−3"),
        ("−2x<6", "x≥−3"),
        ("x²>1", "x>1"),
        ("x=1", "x=x"),
        ("(x-2)(x+1)=0", "x+1=0"),
    ] {
        let report = check_chain(start, &[start, wrong, start]);
        assert_eq!(report.status, Different, "{start} -> {wrong}: {report:?}");
        assert_eq!((report.line, report.checked), (Some(3), 1));
        assert!(!report.ok);
    }
}

#[test]
fn unsupported_input_never_counts_as_equivalent_or_as_an_exact_mismatch() {
    for (start, step) in [
        ("x+1", "(x²-1)/(x-1)"),
        ("x=2", "y=2"),
        ("x=2", "2"),
        ("x=2", "1=1"),
        ("x=2", "solve(x=2)"),
        ("x=2", "x=2=2x/2"),
        ("1", "1≈1"),
        ("1", "1/0"),
        ("1", "1="),
        ("1", "1===1"),
        ("1", "1 = (1=1)"),
        ("1", "1=1    #unchecked"),
        ("1", "1=1;2"),
        ("1", "1=1=1<2"),
        ("1", "1<2"),
        ("1", "2/2x"),
        ("1", ""),
    ] {
        let report = check_chain(start, &[step]);
        assert_eq!(report.status, Refused, "{start} -> {step}: {report:?}");
        assert_eq!(report.line, Some(2));
        assert_eq!(report.checked, 0);
    }
    for bad in ["", "x/x", "1/0", "x=", "3<4", "x+y=1"] {
        let report = check_chain(bad, &["1"]);
        assert_eq!(report.status, Refused, "{bad}: {report:?}");
        assert_eq!(report.line, Some(1));
    }
    assert_eq!(check_chain("1+1=3", &["2"]).status, Different);
    assert_eq!(check_chain("1", &["1"; 33]).status, Refused);
    assert_eq!(check_chain("1", &[] as &[&str]).status, Refused);
}

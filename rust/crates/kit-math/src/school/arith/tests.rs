//! Tests for the proved byte-level rational arithmetic reader and evaluator.
use super::*;
use crate::Rational;

fn eval_q(src: &str) -> Result<Option<Rational>, ZeroDivisor> {
    match eval_fractions(src.as_bytes())? {
        None => Ok(None),
        Some(r) => Ok(Some(Rational::from_ratio_checked(&r).expect("proved ratio must reduce"))),
    }
}

#[test]
fn evaluates_integers_decimals_fractions_precedence_and_grouping() {
    let cases = [
        ("0", "0"),
        ("4+3", "7"),
        ("60+10", "70"),
        ("10 - 3 - 2", "5"),
        ("2 + 3 * 4", "14"),
        ("(2 + 3) * 4", "20"),
        ("24 / 6 / 2", "2"),
        ("24 / (6 / 2)", "8"),
        ("-3", "-3"),
        ("--3", "3"),
        ("-(-3/4)", "3/4"),
        ("1--2", "3"),
        ("0.8/0.008", "100"),
        ("3.407-3-0.4", "7/1000"),
        ("1+3/8", "11/8"),
        ("(-3/4)/(9/8)", "-2/3"),
        ("-3.50-12.75", "-65/4"),
        ("0.000 + 0.0", "0"),
        ("  ( 3 + 1/4 ) * ( 1 + 1/2 ) - ( 2 + 1/2 ) * ( 1 + 1/2 )  ", "9/8"),
        ("30*40*(1+15/100)+20*35*(1-10/100)+(2000-30*40-20*35)-12", "2098"),
        ("(2.6-(20/50*0+15/50*2+5/50*10))/(10/50)", "5"),
        ("126/((1+40/100)*(1-25/100))", "120"),
    ];
    for (src, expected) in cases {
        let got = eval_q(src).ok().flatten().expect(src);
        let want = Rational::parse(expected).unwrap();
        assert_eq!(got, want, "{src}");
    }
}

#[test]
fn refuses_division_by_zero_distinct_from_grammar_miss() {
    for src in [
        "1/0",
        "0/0",
        "5/(3-3)",
        "(1/0)*0",
        "1/(0.000)",
        "10 + 4 / (2 * 3 - 6)",
    ] {
        assert!(matches!(eval_fractions(src.as_bytes()), Err(ZeroDivisor)), "{src}");
    }
}

#[test]
fn misses_non_arithmetic_and_invalid_inputs_so_wider_dsl_handles_them() {
    for src in [
        "",
        "   ",
        "+5",
        ".5",
        "12.",
        "1.2.3",
        "1e5",
        "2^3",
        "given.a + 1",
        "let x = 2\nx + 1",
        "3\n4",
        "1 // comment",
        "(1 + 2",
        "1 + 2)",
        "1 + * 2",
        "123456789012345678901234567890123456789 + 1", // 39 digits > MAX_DIGITS
    ] {
        assert!(matches!(eval_fractions(src.as_bytes()), Ok(None)), "{src}");
    }
    let deep = format!("{}1{}", "(".repeat(101), ")".repeat(101));
    assert!(matches!(eval_fractions(deep.as_bytes()), Ok(None)));
}

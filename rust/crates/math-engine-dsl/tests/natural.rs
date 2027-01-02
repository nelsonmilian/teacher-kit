//! The interactive reader accepts textbook notation. Authored checks stay strict.
use math_engine_core::{Rational, Value};
use math_engine_dsl::{natural::evaluate as read, run};

fn gives(input: &str, dsl: &str) {
    let expected = run(dsl, None, None).unwrap().value;
    let actual = read(input).unwrap_or_else(|e| panic!("{input}: {e}"));
    assert_eq!(actual, expected, "{input}");
}

fn refused(inputs: &[&str]) {
    for input in inputs {
        assert!(read(input).is_err(), "unexpected value for {input}: {:?}", read(input));
    }
}

#[test]
fn numeric_marks_and_signed_mixed_numbers_are_exact_atoms() {
    for (input, dsl) in [
        ("1 1/3 + 1 1/4", "31/12"),
        ("3 5/6 + 1 3/8", "125/24"),
        ("−2 3/4", "-11/4"),
        ("(-1 1/2)^2", "9/4"),
        ("5 − 2 2/4", "5/2"),
        ("3 ÷ 1 1/2", "2"),
        ("1 1/2 ÷ 2 1/2", "3/5"),
        ("1/(2 3/4)", "4/11"),
        ("1\u{00a0}1/2 + ½", "2"),
        ("1½ × (2 + 2)", "6"),
        ("√12 + 2√3", "4*sqrt(3)"),
        ("√(9 + 16) · √(4)", "10"),
        ("√π", "sqrt(PI)"),
        ("2π + pi/2", "5 * PI / 2"),
        ("2(3 + 4)²", "98"),
        ("(2 + 3)(3 − 1)", "10"),
        ("0.1 + 0.2 = 0.3", "true"),
        ("2√2 < 2.8", "false"),
        ("π > 3.14", "true"),
        ("2.3e-4 × 10⁴", "23/10"),
    ] {
        gives(input, dsl)
    }
    assert_eq!(read("9007199254740993 1/3").unwrap(), Value::Rational(Rational::parse("27021597764222980/3").unwrap()));
}

#[test]
fn the_division_sign_keeps_a_compact_school_fraction_together() {
    for (input, dsl) in [
        ("2 ÷ 1/2", "4"),
        ("1/2÷1/4", "2"),
        ("−1 1/2 ÷ 3/4", "-2"),
        ("1/2 ÷ -1/4", "-2"),
        ("2/3²", "2/9"),
        ("2³/4", "2"),
        ("2 / 1 / 2", "1"),
        ("2 ÷ (1/2)^2", "8"),
        ("(2 ÷ 1) / 2", "1"),
    ] {
        gives(input, dsl);
    }
    refused(&["2÷1/2x", "2÷1/2^2", "2÷1/0", "2÷1/2/3", "2÷1 / 2", "1 1 / 3", "x ²", "2 ³"]);
}

#[test]
fn polynomials_keep_the_letter_and_normal_operator_precedence() {
    for (input, dsl) in [
        ("2x + 3x", r#"P("5x")"#),
        ("2(x+1)", r#"P("2x+2")"#),
        ("(x + 8)(x − 8)", "P(1,0,-64)"),
        ("expand((x + 8)(x - 8))", "P(1,0,-64)"),
        ("−x² + 2x − 1", "P(-1,2,-1)"),
        ("(1/2)x", "P(1/2,0)"),
        ("πr²", r#"PI * P("r")^2"#),
        ("derivative(4x⁴ − 6x³ − 8x² + 6x + 3)", "P(16,-18,-16,6)"),
        ("derivative(-t^4 + 2*t^3 - 4*t^2 - 6*t - 7, t)", r#"P("-4t^3+6t^2-8t-6")"#),
        ("d/dx(-6*x^4 - 2*x^2 - 6*x + 8)", "P(-24,0,-4,-6)"),
    ] {
        gives(input, dsl);
    }
}

#[test]
fn real_equations_inequalities_and_systems_use_existing_solvers() {
    for (input, dsl) in [
        ("−7x − 8 = 41", "set(-7)"),
        ("solve(-7*X - 8 = 41, X)", "set(-7)"),
        ("solve(-7*x - 8 == 41)", "set(-7)"),
        ("solve(-7*x - 8 - 41)", "set(-7)"),
        ("solve(x² = 2)", "solve(P(1,0,-2))"),
        ("2(x − 3) = x + 1", "set(7)"),
        ("x² + 1 = 0", "solve(P(1,0,1))"),
        ("−6x − 8 ≥ 16", r#"solve_ineq(P("x"), -4, "<=")"#),
        ("solve(-3*n + 6 < 3, n)", r#"solve_ineq(P("n"), 1, ">")"#),
        ("4 < 2t", r#"solve_ineq(P("t"), 2, ">")"#),
        ("solve([3*x - 3*y == 0, -x - 5*y == -48])", "Point(8,8)"),
        ("solve(3x - 4y = -15, -3x - y = 0)", "Point(-1,3)"),
        ("solve([4*x - 3*y + 10, 2*x - 2*y + 4], [x, y])", "Point(-4,-2)"),
        ("solve([2x − 2y = 12, 4x + 5y = 24], [y, x])", "Point(0,6)"),
        ("solve(2x - 2y = 12 and 4x + 5y = 24)", "Point(6,0)"),
        ("solve({2*x - 2*y = 12, 4*x + 5*y = 24})", "Point(6,0)"),
        ("solve([x+y=3,x+y=4])", "solve([[1,1,3],[1,1,4]])"),
        ("solve([x+y=3,x+y=3])", "solve([[1,1,3],[1,1,3]])"),
        ("solve([x + y + z = 6, 2x - y + z = 3, x + 2y - z = 2])", "[1, 2, 3]"),
        ("solve([x + y + z = 6, 2x - y + z = 3, x + 2y - z = 2], [z, y, x])", "[3, 2, 1]"),
        ("solve(x + y + z = 6, 2x - y + z = 3, x + 2y - z = 2)", "[1, 2, 3]"),
        ("solve({x + y + z = 6, 2x - y + z = 3, x + 2y - z = 2})", "[1, 2, 3]"),
        ("solve(x + y + z = 6 and 2x - y + z = 3 and x + 2y - z = 2)", "[1, 2, 3]"),
        ("solve([x + y + z = 6, 2x + 2y + 2z = 12, x - y = 1])", "solve([[1,1,1,6],[2,2,2,12],[1,-1,0,1]])"),
        ("solve([x + y + z = 6, 2x + 2y + 2z = 13, x - y = 1])", "set()"),
        ("solve([2x + 1 = 7])", "set(3)"),
        ("solve([2x + 1 = 7], [x])", "set(3)"),
    ] {
        gives(input, dsl);
    }
}

#[test]
fn ambiguous_fraction_and_power_boundaries_need_grouping() {
    refused(&[
        "1/2 3/4", "1/2 ½", "1/-2 1/3", "1 2/3 4/5", "3/4 1/4",
        "2^3x", "2^-3x", "x^2(1+2)", "x^2²", "2x ^ 2 3/4",
        "√2π", "√πx", "√π²", "√pi/2", "√2/3", "√(x)", "√x",
        "d/dx(x,y)", "d/dx(y^2)", "d/(dx(x))", "d/dx(x) + 1", "d/dfoo(x)",
        "solve(x and x)", "solve(x=1 and x)", "solve(x=1 and y=2 and x=1)",
        "solve({x,x})", "solve({x+y,x-y})", "solve({x=1,y=2])", "solve({x=1,y=2})+3",
    ]);
    gives("(2^3)x", "P(8,0)");
    gives("2³x", "P(8,0)");
    gives("x²(x+1)", "P(1,1,0,0)");
}

#[test]
fn no_guessing_ambiguous_input_or_discarding_domains() {
    refused(&[
        "", "1 2", "2.0 1/3", "1 0/3", "0 1/3", "2 4/3", "1 2/0", "3 1/2x",
        "1/2x", "6÷2(1+2)", "1/-2x", "1/(x+1)x", "1/2π", "1/2√3",
        "1/0", "0^0", "√-1", "√9x", "√2^2", "√(1+2", "≈3", "x^0", "x/x",
        "(x^2-1)/(x-1)", "0*(1/x)", "2e", "2e+", "x2", "xy", "sinx", "f(x)", "x(2)",
        "PIE", "pie", "2 cm", "√", "1=2=3", "1<x<3", "x==", "x===3", "x=>3",
        "x+y=1", "x+y-y=1", "solve(2)", "solve(x=2,y)", "solve(x = 1, x = 2)",
        "solve([x*y=3,x+y=4])",
        "solve([x+y=3,x-y=4],[x,x])", "solve([x+y=3,x-y=4],[x,z])",
        "solve([x+y<1,x-y=2])", "solve([x+y=3,x-y])", "solve([x+y=3,x-y=1, x=2])",
        "derivative(x^2,y)", "derivative(x*y)", "derivative(P(x) = x^2)",
        "x=1; x=2", "1 // 2", "2#x", "2\n(3)", "2\n1/2", "1 1/2#note",
        "let x=3; x", "'√2'", "given.n", "keep(\"x\", 1)", "if 1==1 {2} else {3}",
        "2^999999999", "x^1000000", "1e99999", "x + (2=2)", "expand(x, y)",
        &"(".repeat(2000), &"1+".repeat(5000), &"x".repeat(5000),
    ]);
}

#[test]
fn authored_programs_and_bindings_do_not_opt_in() {
    for src in ["1 2/3", "√9", "2π", "2x", "2(3+4)", "x = 2", "derivative(x^2)"] {
        assert!(run(src, None, None).is_err(), "{src}");
    }
    assert_eq!(run("let x = 3; x * 2", None, None).unwrap().value.to_string(), "6");
}

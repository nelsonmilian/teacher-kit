//! What the engine works out exactly where a school problem needs it: factoring of any size, roots of squares,
//! values of functions on their real domains, angles as decimals, solutions that repeat and decimal writings.
use math_engine_dsl::run;

fn shows(src: &str, key: &str) {
    let value = run(src, None, None).unwrap_or_else(|e| panic!("{src}: {e}")).value;
    assert_eq!(value.format_as(None).unwrap(), key, "{src}");
}

/// A rounded number, written as a decimal.
fn rounds(src: &str, key: &str) {
    let value = run(src, None, None).unwrap_or_else(|e| panic!("{src}: {e}")).value;
    assert_eq!(value.format_as(Some(math_engine_core::ShowAs::Decimal)).unwrap(), key, "{src}");
}

fn refuses(src: &str, why: &str) {
    match run(src, None, None) {
        Ok(out) => panic!("{src} gave {}", out.value),
        Err(e) => assert!(e.to_string().contains(why), "{src}: {e}"),
    }
}

fn states(src: &str, yes: &[&str], no: &[&str]) {
    let v = run(src, None, None).unwrap_or_else(|e| panic!("{src}: {e}")).value;
    for s in yes {
        assert!(v.matches_answer(s, None, None).unwrap_or(false), "{src} should accept {s}, got {v}");
    }
    for s in no {
        assert!(!v.matches_answer(s, None, None).unwrap_or(false), "{src} accepted {s}");
    }
}

#[test]
fn a_polynomial_past_degree_16_is_factored_exactly() {
    // In one letter: the letter, repeated factors and every other factor, at any degree.
    shows(r#"P("x^18 - 1").factored()"#, "(x + 1)(x - 1)(x^2 - x + 1)(x^2 + x + 1)(x^6 - x^3 + 1)(x^6 + x^3 + 1)");
    shows(r#"P("x^20 + x^19 + 2").factored()"#, "x^20 + x^19 + 2");
    states(r#"(P("x^9 + 2")^2 * P("x^3")).factored()"#, &["x^3(x^9 + 2)^2"], &["x^3(x^{18} + 4x^9 + 4)"]);
    // In several letters: grouping, letters read as one, and one read in one letter past degree 16.
    states(r#"P("a^2x + a^2y - b^2x - b^2y").factored()"#, &["(a + b)(a - b)(x + y)"], &["(a^2 - b^2)(x + y)"]);
    states(r#"P("x^4y^2 - z^6").factored()"#, &["(x^2y + z^3)(x^2y - z^3)"], &["x^4y^2 - z^6"]);
    shows(r#"P("x^6y^6z^6 + x^5 + 1").factored()"#, "x^6y^6z^6 + x^5 + 1");
    states(r#"P("x^8y^8 - 1").factored()"#, &["(xy - 1)(xy + 1)(x^2y^2 + 1)(x^4y^4 + 1)"], &["(x^4y^4 - 1)(x^4y^4 + 1)"]);
    // One the engine cannot take apart is refused, not guessed.
    refuses(
        r#"(P("x^6 + y^6 + z^6 + x^5y + 1") * P("x^6 + y^6 + z^6 + y^5z + 2")).factored()"#,
        "could not be shown to have no factor",
    );
}

#[test]
fn what_every_term_holds_comes_out_beside_pi_or_a_root() {
    shows(r#"(2 * PI * P("x") + 4).factored()"#, r"2(\pi x + 2)");
    shows(r#"(-2 * PI * P("x") - 4).factored()"#, r"-2(\pi x + 2)");
    shows(r#"(PI * P("x") * P("y") + 2 * P("x")).factored()"#, r"x(\pi y + 2)");
    shows(r#"(2 * PI * P("x")^2 * P("y") + 6 * PI^2 * P("x") * P("y")).factored()"#, r"2\pi xy(x + 3\pi)");
    states(r#"(2 * PI * P("x") + 4).factored()"#, &[r"2(\pi x + 2)", r"2(2 + \pi x)"], &[r"2\pi x + 4", r"(\pi x + 2)"]);
    // Past a letter to the power 1 whose parts share nothing, factoring beside a root is not worked out.
    refuses(r#"(sqrt(2) * P("x")^2 + 2).factored()"#, "Cannot factor");
    // A name goes by the degree and the terms, whatever the numbers are.
    shows(r#"(PI * P("x")^2 + PI).name()"#, "quadratic binomial");
    shows(r#"(PI * P("x")^2 + sqrt(2) * P("x") + 1).name("es")"#, "trinomio cuadrático");
}

#[test]
fn the_root_of_an_exact_square_is_its_size() {
    // A number: however long the sum under the root, and with a sum below.
    shows("let x = PI - 4\nsqrt(x * x)", "4 - π");
    shows("let x = PI + sqrt(2)\nsqrt(x * x)", "π + √2");
    shows("let x = root(2, 3) + root(3, 3)\nsqrt(x * x)", "∛2 + ∛3");
    shows("let x = 1 - PI\nroot(x * x * x, 3)", "1 - π");
    shows("let x = 1 / (PI - 4)\nsqrt(x * x) * (4 - PI)", "1");
    for x in ["1 / (PI + root(20, 3) + root(29, 3))", "1 / ((sqrt(2) - PI) * (root(3, 3) - root(26, 4)))"] {
        shows(&format!("let x = {x}\nsqrt(x * x) - x"), "0");
    }
    // One that is no square stays under its root.
    shows("sqrt(PI ^ 2 + 1)", "√(π^2 + 1)");
    // A polynomial in several letters, or with π or a root among its numbers.
    shows(r#"sqrt((P("x") + P("y")) ^ 2)"#, "|x + y|");
    shows(r#"sqrt(P("a") ^ 2 - 2 * P("a") * P("b") + P("b") ^ 2)"#, "|a - b|");
    shows(r#"root((P("x") - P("y")) ^ 4, 4)"#, "|x - y|");
    shows(r#"root((P("x") + P("y")) ^ 3, 3)"#, "x + y");
    shows(r#"sqrt((P("x") + P("y")) ^ 2 + 1)"#, r"\sqrt{x^2 + 2xy + y^2 + 1}");
    shows(r#"sqrt((2 * PI * P("x") + 1) ^ 2).at(-1)"#, "2π - 1");
}

#[test]
fn a_function_at_a_point_has_a_value_only_where_it_is_real() {
    // What the function is taken of is placed between bounds and set against where the function has values.
    for (f, at) in [
        (r#"ln(cos(P("x")))"#, "2"),
        (r#"log(cos(P("x")), 10)"#, "2"),
        (r#"sqrt(cos(P("x")))"#, "2"),
        (r#"root(cos(P("x")), 4)"#, "2"),
        (r#"asin(2 * sin(P("x")))"#, "1"),
        (r#"ln(sin(P("x")))"#, "4"),
    ] {
        refuses(&format!("{f}.at({at})"), "There is no real value at this point");
    }
    refuses(r#"sqrt(P("x")).at(-1)"#, "even root of negative number is not real");
    refuses(r#"asin(P("x")).at(3)"#, "asin takes a number from -1 to 1");
    // Where it has one, the value stays exact, and rounds on request.
    shows(r#"ln(cos(P("x"))).at(1)"#, r"\ln(\cos 1)");
    rounds(r#"rounded(ln(cos(P("x"))).at(1), 0.001)"#, "-0.616");
    rounds(r#"rounded(root(cos(P("x")), 4).at(1), 0.0001)"#, "0.8574");
    rounds(r#"rounded(log(sin(P("x")), 10).at(1), 0.0001)"#, "-0.075");
    rounds(r#"rounded(exp(sin(P("x"))).at(1), 0.0001)"#, "2.3198");
    shows(r#"asin(P("x")).at(1/3)"#, r"\arcsin(\frac{1}{3})");
    rounds(r#"rounded(asin(P("x")).at(1/3), 0.0001)"#, "0.3398");
}

#[test]
fn an_angle_with_no_exact_value_is_a_decimal_when_rounded() {
    rounds("rounded(inDegrees(atan(3 / 4)), 0.1)", "36.9");
    rounds("rounded(inDegrees(asin(1 / 3)), 0.01)", "19.47");
    rounds("rounded(inDegrees(acos(-1 / 3)), 0.01)", "109.47");
    rounds("rounded(inDegrees(atan(-7)), 0.01)", "-81.87");
    rounds("rounded(inDegrees(atan(1000)), 0.0001)", "89.9427");
    rounds("rounded(atan(sqrt(2)), 0.000001)", "0.955317");
    rounds("rounded(inDegrees(asin(sin(30.5))), 0.01)", "30.5");
    // An angle in degrees that is any real number: inDegrees(1) is one radian.
    rounds("rounded(sin(inDegrees(1)), 0.001)", "0.841");
    rounds("rounded(cos(sqrt(2)), 0.0001)", "0.9997");
    // Special angles stay exact, and none is made of a number out of the domain.
    shows("inDegrees(atan(1))", "45");
    refuses("asin(2)", "asin takes a number from -1 to 1");
    refuses("rounded(acos(3 / 2), 0.1)", "acos takes a number from -1 to 1");
    // Without rounding, each says how to get the decimal.
    refuses("atan(3 / 4)", "round it, as rounded(inDegrees(atan(3/4)), 0.1)");
    refuses("sin(1)", "exact trig needs a multiple of 3/4°, got 1°; for a decimal, round it");
    refuses("sin(inDegrees(1))", "for a decimal, round it");
    // A decimal does not say whether it is in degrees or radians, so it is not taken as an angle.
    refuses("rounded(sin(sin(30.5)), 0.1)", "An angle known only as a decimal");
}

#[test]
fn every_angle_with_a_value_and_a_start_beside_pi() {
    states(
        "Every(0.34, 2 * PI)",
        &[r"0.34 + 2\pi k", r"\frac{17}{50} + 2\pi k", r"0.34 + 2\pi n"],
        &[r"0.35 + 2\pi k", r"0.34 + \pi k", r"2\pi k"],
    );
    // A start is taken from 0 up to the step: -7 and -7 + 4π start the same family.
    states("Every(-7, 2 * PI)", &[r"-7 + 2\pi k", r"-7 + 4\pi + 2\pi k"], &[r"-7 + \pi k"]);
    shows("Every(0.34, 2 * PI).within(0, 10)", "17/50, 17/50 + 2π");
    shows("Every(PI / 6 + 1, 2 * PI).and(Every(1 - PI / 6, PI))", "1 - π/6 + 2πk, 1 + π/6 + 2πk, 1 + 5π/6 + 2πk");
    // No sine or cosine is past 1 or -1: there is no angle for those values, and the rest are kept.
    states("asin.all(2)", &["no solution", r"\emptyset"], &[r"\frac{\pi}{2} + 2\pi k"]);
    shows("acos.all([2])", "∅");
    shows("asin.all([1/2, 2, -3, 1])", "π/6 + 2πk, π/2 + 2πk, 5π/6 + 2πk");
    // Degrees of a start beside π are not a number of degrees, so they are not written.
    refuses("Every(0.34, 2 * PI).inDegrees()", "no exact number of degrees");
}

#[test]
fn a_kept_line_is_written_with_decimals_when_asked() {
    let out = run(
        "let line = Equation(\"y\", P(2.5, 10))\nkeep(\"line\", line, \"decimal\")\nkeep(\"cost\", P(2.5, 10), \"decimal\")\nkeep(\"third\", P(1/3, 1), \"decimal\")\nkeep(\"plain\", line)\nline",
        None,
        None,
    )
    .unwrap();
    let kept = |name: &str| {
        let k = out.kept.get(name).unwrap();
        (k.formatted.clone(), k.tex.clone())
    };
    assert_eq!(kept("line"), ("y = 2.5x + 10".into(), "y = 2.5x + 10".into()));
    assert_eq!(kept("cost"), ("2.5x + 10".into(), "2.5x + 10".into()));
    // A number with no ending decimal keeps its fraction, and one not asked for decimals is as it was.
    assert_eq!(kept("third").0, "1/3x + 1");
    assert_eq!(kept("plain"), ("y = 5/2x + 10".into(), r"y = \frac{5}{2}x + 10".into()));
}

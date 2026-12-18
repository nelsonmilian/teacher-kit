use math_engine_dsl::run;
use math_engine_core::solver::Interval;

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
    math_engine_core::assume::with_positive(positive.chars().collect(), || {
        let value = run(check, None, None).unwrap().value;
        value.matches_answer(stated, Some(math_engine_core::ShowAs::Math), None).unwrap_or(false)
    })
}

#[test]
fn a_log_of_one_term_is_the_logs_of_its_letters_sizes_on_the_same_domain() {
    let x = "let x=P(\"x\"); let y=P(\"y\"); ";
    for (check, right, wrong) in [
        // Bars on a square are left to take off: |x^2| is x^2.
        ("ln(x^2)", vec![r"2\ln|x|", r"\ln(x^2)"], vec![r"2\ln x", r"\ln x", r"\ln|x^2|"]),
        ("ln(x^3)", vec![r"3\ln x", r"\ln(x^3)"], vec![r"3\ln|x|"]),
        ("ln(x^2*y)", vec![r"2\ln|x| + \ln y", r"\ln(x^2y)"], vec![r"2\ln x + \ln y", r"\ln|x| + \ln y"]),
        // xy is above zero where both are below zero too: ln x + ln y has a smaller domain, and ln|x| + ln|y| a
        // larger one.
        ("ln(x*y)", vec![r"\ln(xy)", r"\ln(yx)"], vec![r"\ln x + \ln y", r"\ln|x| + \ln|y|"]),
        ("ln(x/y)", vec![r"\ln\left(\frac{x}{y}\right)", r"-\ln\left(\frac{y}{x}\right)"], vec![r"\ln x - \ln y", r"\ln|x| - \ln|y|"]),
        ("ln(-x)", vec![r"\ln(-x)"], vec![r"\ln x", r"\ln|x|"]),
        // What comes out from under the root is left to take out.
        // (The engine's own printing, \sqrt{x^2y^2}, is its key: a writing of its own is not.)
        ("root(x^2*y^2)", vec!["|x||y|", "|xy|"], vec!["xy", "x|y|", r"\sqrt{y^2x^2}"]),
    ] {
        let check = format!("{x}{check}");
        for s in right {
            assert!(states(&check, s, ""), "{check} = {s}");
        }
        for s in wrong {
            assert!(!states(&check, s, ""), "{check} != {s}");
        }
    }
    // Said to be above zero, the letters need no bars, and a key with them has bars left to take off. A student
    // who writes them is still right: that is the grader's.
    let check = format!("{x}ln(x^2*y)");
    for s in [r"2\ln x + \ln y", r"\ln(x^2y)"] {
        assert!(states(&check, s, "xy"), "{s}");
    }
    assert!(!states(&check, r"2\ln|x| + \ln y", "xy"));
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

#[test]
fn an_odd_root_of_a_product_is_one_radical_however_it_is_written() {
    let x = "let x=P(\"x\"); ";
    for (check, right, wrong) in [
        ("root(2*x,3)*root(x+2,3)^2", vec![r"\sqrt[3]{2x(x + 2)^{2}}", r"\sqrt[3]{2x^3 + 8x^2 + 8x}"], vec![r"\sqrt[3]{2x(x + 2)}"]),
        ("root(x^2-1,3)", vec![r"\sqrt[3]{x^2 - 1}", r"\sqrt[3]{x + 1}\sqrt[3]{x - 1}"], vec![r"\sqrt[3]{x^2 + 1}"]),
        // An even root of a product is not the product of the roots: √(x^2 - 1) has a value at x = -2.
        ("root(x+1)*root(x-1)", vec![r"\sqrt{x + 1}\sqrt{x - 1}"], vec![r"\sqrt{x^2 - 1}"]),
    ] {
        let check = format!("{x}{check}");
        for s in right {
            assert!(states(&check, s, ""), "{check} = {s}");
        }
        for s in wrong {
            assert!(!states(&check, s, ""), "{check} != {s}");
        }
    }
}

#[test]
fn a_root_and_a_letter_beside_its_power_print_as_a_book_writes_them() {
    for (check, expected) in [
        ("let x=P(\"x\"); x^(1/2)", r"\sqrt{x}"),
        ("let x=P(\"x\"); 3*x^(1/2)", r"3\sqrt{x}"),
        ("let x=P(\"x\"); x^(1/4)", r"\sqrt[4]{x}"),
        ("let x=P(\"x\"); let n=P(\"n\"); x*pow(x,n)", r"x\cdot x^{n}"),
        ("let x=P(\"x\"); let y=P(\"y\"); x*pow(y,x)", "xy^{x}"),
        // Bars stand right after the log, and a minus of a minus is a plus.
        ("let x=P(\"x\"); (1/x).integral()", r"\ln|x| + C"),
        ("let x=P(\"x\"); tan(x).integral(2, 3)", r"-\ln|\cos 3| + \ln|\cos 2|"),
        // A number of two terms stands in brackets before what it multiplies.
        ("let x=P(\"x\"); (PI+1)*sin(x)", r"(1 + \pi)\sin x"),
        ("let x=P(\"x\"); (sqrt(2)-3)*sin(x)/sqrt(x)", r"\frac{(\sqrt{2} - 3)\sin x}{\sqrt{x}}"),
        ("let x=P(\"x\"); (sqrt(2)+1)*ln(x)+1", r"(1 + \sqrt{2})\ln x + 1"),
        ("let x=P(\"x\"); sin(x)*(PI-1)", r"(\pi - 1)\sin x"),
        // The whole numbers of a product are one number in front.
        ("let x=P(\"x\"); (sin(3*x)^2).derivative()", r"6\sin(3x)\cdot \cos(3x)"),
        ("let x=P(\"x\"); let y=P(\"y\"); root(x^3*y, 3)*1", r"x\sqrt[3]{y}"),
        // A root of a term with what is whole taken out, where that keeps every point it has a value at.
        ("let x=P(\"x\"); root(12*x^3)", r"2x\sqrt{3x}"),
        ("let x=P(\"x\"); root(x^2)", "|x|"),
        ("let x=P(\"x\"); root(x^6)", "x^2|x|"),
        ("let x=P(\"x\"); root(-x^3)", r"|x|\sqrt{-x}"),
        ("let x=P(\"x\"); root(-16*x^4, 3)", r"-2x\sqrt[3]{2x}"),
        ("let x=P(\"x\"); let y=P(\"y\"); root(x^3*y)", r"|x|\sqrt{xy}"),
        ("let x=P(\"x\"); let y=P(\"y\"); root(18*x^5*y^2)", r"\sqrt{18x^5y^2}"),
    ] {
        assert_eq!(run(check, None, None).unwrap().value.to_latex(None).unwrap(), expected, "{check}");
    }
}

#[test]
fn a_printing_that_reads_as_another_function_is_not_the_key() {
    // These were printed for (π + 1) sin x and (√2 − 3) sin x / √x, and taken as their keys.
    assert!(!key("let x=P(\"x\"); (PI+1)*sin(x)", r"1 + \pi\sin x"));
    assert!(!key("let x=P(\"x\"); (sqrt(2)-3)*sin(x)/sqrt(x)", r"\frac{-3 + \sqrt{2}\sin x}{\sqrt{x}}"));
    assert!(!key("let x=P(\"x\"); (sqrt(2)-3)*sin(x)/sqrt(x)", r"\frac{\sqrt{2} - 3\sin x}{\sqrt{x}}"));
    assert!(key("let x=P(\"x\"); (PI+1)*sin(x)", r"(1 + \pi)\sin x"));
    assert!(key("let x=P(\"x\"); (sqrt(2)-3)*sin(x)/sqrt(x)", r"-\frac{(3 - \sqrt{2})\sin x}{\sqrt{x}}"));
}

#[test]
fn an_area_under_a_root_is_worked_in_decimals_where_the_root_is_smooth() {
    for (check, expected) in [
        ("rounded(integral(root(x^2+1), 0, 1), 0.001)", "287/250"),
        ("rounded(integral(root(x^3+1), 0, 1), 0.0001)", "5557/5000"),
        ("rounded(integral((x^2+1)^(1/3), 0, 2), 0.0001)", "6443/2500"),
        ("rounded(integral(1/root(x^2+1), 0, 1), 0.0001)", "4407/5000"),
        // Where the root comes to zero its slope has no bound, and the panels there are bounded by their least
        // and greatest values: a quarter circle is π/4, half of one π/2, and the area under √(x - x²) is π/8.
        ("rounded(integral(root(1-x^2), 0, 1), 0.001)", "157/200"),
        ("rounded(integral(root(1-x^2), -1, 1), 0.0001)", "3927/2500"),
        ("rounded(integral(root(x-x^2), 0, 1), 0.001)", "393/1000"),
        ("rounded(integral((4-x^2)^(3/2), 0, 2), 0.001)", "377/40"),
        // An exact area with a log of a cosine in it is rounded too: the cosine of a number here is in radians.
        ("rounded(tan(x).integral(2, 3), 0.001)", "-867/1000"),
        ("rounded(tan(x).integral(0, 1), 0.001)", "77/125"),
        ("rounded(cot(x).integral(1, 2), 0.001)", "39/500"),
    ] {
        let value = run(&format!("let x=P(\"x\"); {check}"), None, None).unwrap().value;
        assert_eq!(value.to_string(), expected, "{check}");
    }
    // Below zero a root has no value, and where it comes to zero under a fraction the area is not bounded
    // here: refused, not guessed.
    for check in [
        "rounded(integral(root(x), -1, 1), 0.001)",
        "rounded(integral(root(1-x^2), 0, 2), 0.001)",
        "rounded(integral(1/root(1-x^2), 0, 1), 0.001)",
    ] {
        assert!(run(&format!("let x=P(\"x\"); {check}"), None, None).is_err(), "{check}");
    }
}

/// Whether the check's value takes the stated key, every letter any real number.
fn key(check: &str, stated: &str) -> bool {
    let value = run(check, None, None).unwrap_or_else(|e| panic!("{check}: {e}")).value;
    value.matches_answer(stated, Some(math_engine_core::ShowAs::Math), None).unwrap_or(false)
}

#[test]
fn a_key_with_something_left_to_do_is_refused_and_its_finished_writings_are_taken() {
    let x = "let x=P(\"x\"); let y=P(\"y\"); let V=P(\"V\"); let r=P(\"r\"); ";
    for (check, right, wrong) in [
        // Sines and cosines that a shorter writing does without, and more terms than the answer has.
        ("sin(x)*cot(x)", vec![], vec![r"\sin x \cot x", r"\frac{\sin x\cos x}{\sin x}"]),
        ("sec(x)*csc(x)", vec![r"\sec x\csc x", r"\frac{1}{\sin x\cos x}"], vec![r"\tan x\csc^2 x", r"\frac{\sin x}{\sin^2 x\cos x}"]),
        ("csc(x)*cos(x)", vec![r"\cot x"], vec![r"\csc x\cos x", r"\frac{\cos x}{\sin x}"]),
        ("tan(x)^2", vec![r"\tan^2 x"], vec![r"\frac{\sin^2 x}{\cos^2 x}", r"\sec^2 x - 1"]),
        // Something whole left under a root.
        ("root(x^3*12)", vec![r"2x\sqrt{3x}"], vec![r"\sqrt{12x^3}", r"2\sqrt{3x^3}", r"x\sqrt{12x}"]),
        ("root(x^2)", vec!["|x|"], vec![r"\sqrt{x^2}"]),
        ("Equation(V, r^3*PI*F(4,3)).solvedFor(\"r\")", vec![r"r = \sqrt[3]{\frac{3V}{4\pi}}"], vec![r"r = \sqrt[3]{\frac{6V}{8\pi}}"]),
        // Not in lowest terms: a number or a π above and below.
        ("sin(x)*F(3,2)", vec![r"\frac{3\sin x}{2}", r"\frac{3}{2}\sin x"], vec![r"\frac{6\sin x}{4}", r"\frac{3\pi\sin x}{2\pi}"]),
        ("sin(x)*PI/2", vec![r"\frac{\pi\sin x}{2}"], vec![r"\frac{2\pi\sin x}{4}", r"\frac{\pi^2\sin x}{2\pi}"]),
        ("root(2*x).derivative()", vec![r"\frac{\sqrt{2}}{2\sqrt{x}}", r"\frac{1}{\sqrt{2x}}", r"\frac{\sqrt{2x}}{2x}"], vec![r"\frac{2}{2\sqrt{2x}}", r"\frac{2\sqrt{2}}{4\sqrt{x}}"]),
        ("root(3*x)*2/((x+1)*3)", vec![r"\frac{2\sqrt{3x}}{3x + 3}", r"\frac{2\sqrt{3x}}{3(x + 1)}"], vec![r"\frac{4\sqrt{3x}}{6x + 6}"]),
        ("x*PI*root(3)/((x+2)*2)", vec![r"\frac{\sqrt{3}\pi x}{2x + 4}", r"\frac{\sqrt{3}\pi x}{2(x + 2)}"], vec![r"\frac{2\sqrt{3}\pi x}{4x + 8}"]),
        ("(root(2)+1)/(x*2)", vec![r"\frac{1 + \sqrt{2}}{2x}", r"\frac{\sqrt{2} + 1}{2x}"], vec![r"\frac{2 + 2\sqrt{2}}{4x}"]),
        // The powers of x that roots hide, shared by every term above and the one below.
        (
            "(root(x)+root(x,3)+ln(x)).derivative()",
            vec![r"\frac{1}{2\sqrt{x}} + \frac{1}{3\sqrt[3]{x^2}} + \frac{1}{x}"],
            vec![r"\frac{2x\sqrt{x} + 3x\sqrt[3]{x^2} + 6\sqrt{x}\sqrt[3]{x^2}}{6x\sqrt{x}\sqrt[3]{x^2}}"],
        ),
        // Numbers: logs of plain numbers left apart, and a power of 1.
        ("ln(2)+ln(3)*2", vec![r"\ln 18"], vec![r"\ln 2 + 2\ln 3", r"\ln 2 + \ln 9"]),
        ("ln(5)*F(25,32)-ln(2)*F(23,16)", vec![r"\frac{25}{32}\ln 5 - \frac{23}{16}\ln 2"], vec![]),
        ("exp(1)-1", vec!["e - 1"], vec!["e^1 - 1", "e^{1} - 1"]),
    ] {
        let check = format!("{x}{check}");
        for s in right {
            assert!(key(&check, s), "{check} = {s}");
        }
        for s in wrong {
            assert!(!key(&check, s), "{check} != {s}");
        }
    }
}

#[test]
fn a_key_has_no_more_terms_than_the_finished_answer_however_the_check_built_it() {
    let x = "let x=P(\"x\"); ";
    for (check, right, wrong) in [
        // The check builds two terms, and the answer is one.
        ("sin(x)^2 + cos(x)^2", vec!["1"], vec![r"\sin^2 x + \cos^2 x", r"(\sin x)^{2} + (\cos x)^{2}"]),
        ("1 - sin(x)^2", vec![r"\cos^2 x"], vec![r"1 - \sin^2 x"]),
        ("1 - cos(x)^2", vec![r"\sin^2 x"], vec![r"1 - \cos^2 x"]),
        ("csc(x)^2 - 1", vec![r"\cot^2 x"], vec![r"\csc^2 x - 1", r"(\csc x)^{2} - 1", r"\frac{\cos^2 x}{\sin^2 x}"]),
        ("sec(x)^2 - 1", vec![r"\tan^2 x"], vec![r"\sec^2 x - 1"]),
        ("tan(x)^2 + 1", vec![r"\sec^2 x", r"\frac{1}{\cos^2 x}"], vec![r"\tan^2 x + 1"]),
        // An angle doubled is one term as it is written, and its two terms are no key for it.
        ("cos(2*x)", vec![r"\cos(2x)", r"\cos 2x"], vec![r"\cos^2 x - \sin^2 x", r"1 - 2\sin^2 x"]),
        ("cos(x)^2 - sin(x)^2", vec![r"\cos^2 x - \sin^2 x", r"\cos(2x)", r"1 - 2\sin^2 x", r"2\cos^2 x - 1"], vec![]),
        ("sin(2*x)", vec![r"\sin(2x)", r"2\sin x\cos x"], vec![]),
        ("2*sin(x)^2 + cos(x)^2", vec![r"\sin^2 x + 1", r"2 - \cos^2 x", r"2\sin^2 x + \cos^2 x"], vec![]),
        // The check builds one term, and the finished answer has three.
        ("abs(x + 1)^2*sin(x)", vec![r"(x^2 + 2x + 1)\sin x", r"(x + 1)^2\sin x"], vec![r"|x + 1|^2\sin x"]),
    ] {
        let check = format!("{x}{check}");
        for s in right {
            assert!(key(&check, s), "{check} = {s}");
        }
        for s in wrong {
            assert!(!key(&check, s), "{check} != {s}");
        }
    }
}

#[test]
fn bars_to_an_even_power_are_left_to_drop() {
    let x = "let x=P(\"x\"); ";
    for (check, right, wrong) in [
        ("abs(x)^2", vec!["x^2"], vec!["|x|^2", "|x|^{2}", "(|x|)^{2}"]),
        ("abs(x)^4", vec!["x^4"], vec!["|x|^4"]),
        ("abs(x - 1)^2", vec!["x^2 - 2x + 1"], vec!["|x - 1|^2"]),
        ("abs(sin(x))^2", vec![r"\sin^2 x"], vec![r"|\sin x|^2"]),
        // To an odd power the bars stay.
        ("abs(x)^3", vec!["|x|^3", "x^2|x|"], vec!["x^3"]),
    ] {
        let check = format!("{x}{check}");
        for s in right {
            assert!(key(&check, s), "{check} = {s}");
        }
        for s in wrong {
            assert!(!key(&check, s), "{check} != {s}");
        }
    }
}

#[test]
fn a_root_that_reads_as_another_root_or_as_none_is_left_to_do() {
    let x = "let x=P(\"x\"); let y=P(\"y\"); ";
    for (check, right, wrong) in [
        // A root of a square is a size, and a root of a power is a lower root.
        ("root((x - 1)^2)", vec!["|x - 1|"], vec![r"\sqrt{x^2 - 2x + 1}", r"\sqrt{(x - 1)^2}"]),
        ("root(sin(x)^2)", vec![r"|\sin x|"], vec![r"\sqrt{\sin^2 x}", r"\sqrt{(\sin x)^{2}}"]),
        ("root(x^2, 6)", vec![r"\sqrt[3]{|x|}"], vec![r"\sqrt[6]{x^2}"]),
        ("root((x - 1)^2, 6)", vec![r"\sqrt[3]{|x - 1|}"], vec![r"\sqrt[6]{x^2 - 2x + 1}"]),
        ("root(x^2, 4)", vec![r"\sqrt{|x|}"], vec![r"\sqrt[4]{x^2}", r"\sqrt{x}"]),
        ("root(x^3, 6)", vec![r"\sqrt{x}"], vec![r"\sqrt[6]{x^3}"]),
        ("root(root(x))", vec![r"\sqrt[4]{x}"], vec![r"\sqrt{\sqrt{x}}"]),
        // The sign under an odd root comes out.
        ("root(-x, 3)", vec![r"-\sqrt[3]{x}"], vec![r"\sqrt[3]{-x}"]),
        ("root(1 - x, 3)", vec![r"-\sqrt[3]{x - 1}"], vec![r"\sqrt[3]{1 - x}", r"\sqrt[3]{-x + 1}"]),
        ("root(-sin(x), 3)", vec![r"-\sqrt[3]{\sin x}"], vec![r"\sqrt[3]{-\sin x}"]),
        // A number that comes out from under a root of a function, and a fraction that stays under one only with π.
        ("root(4*sin(x))", vec![r"2\sqrt{\sin x}"], vec![r"\sqrt{4\sin x}"]),
        ("root(sin(x)/2)", vec![r"\frac{\sqrt{2\sin x}}{2}"], vec![r"\sqrt{\frac{\sin x}{2}}"]),
        ("root(x/(4*PI))", vec![r"\frac{1}{2}\sqrt{\frac{x}{\pi}}", r"\frac{\sqrt{x}}{2\sqrt{\pi}}"], vec![r"\sqrt{\frac{x}{4\pi}}"]),
        // One root of its own index, with nothing to bring out, is finished.
        ("root(x^2 + 1)", vec![r"\sqrt{x^2 + 1}"], vec![]),
        ("root(2*x)", vec![r"\sqrt{2x}", r"\sqrt{2}\sqrt{x}"], vec![]),
        ("root(2*x + 2)", vec![r"\sqrt{2x + 2}", r"\sqrt{2}\sqrt{x + 1}"], vec![]),
        ("root(1 - x)", vec![r"\sqrt{1 - x}", r"\sqrt{-x + 1}"], vec![]),
        ("root(-x)", vec![r"\sqrt{-x}"], vec![]),
        ("root(x*y)", vec![r"\sqrt{xy}"], vec![]),
        ("root(x/y)", vec![r"\sqrt{\frac{x}{y}}"], vec![]),
        ("root(x/y, 3)", vec![r"\sqrt[3]{\frac{x}{y}}", r"\frac{\sqrt[3]{x}}{\sqrt[3]{y}}"], vec![]),
        ("root(x^2, 3)", vec![r"\sqrt[3]{x^2}", r"(\sqrt[3]{x})^2", r"x^{\frac{2}{3}}"], vec![]),
        ("root(x^2 - 1, 3)", vec![r"\sqrt[3]{x^2 - 1}", r"\sqrt[3]{x + 1}\sqrt[3]{x - 1}"], vec![]),
        ("root(4*x, 6)", vec![r"\sqrt[6]{4x}"], vec![]),
        ("root(x/PI)", vec![r"\sqrt{\frac{x}{\pi}}"], vec![]),
        ("root(3*x/(4*PI), 3)", vec![r"\sqrt[3]{\frac{3x}{4\pi}}"], vec![]),
        ("root(2*PI*x)", vec![r"\sqrt{2\pi x}"], vec![]),
        ("root(abs(x), 3)", vec![r"\sqrt[3]{|x|}"], vec![]),
        ("root(ln(x))", vec![r"\sqrt{\ln x}"], vec![]),
    ] {
        let check = format!("{x}{check}");
        for s in right {
            assert!(key(&check, s), "{check} = {s}");
        }
        for s in wrong {
            assert!(!key(&check, s), "{check} != {s}");
        }
    }
}

#[test]
fn a_key_is_read_in_its_usual_writings() {
    let x = "let x=P(\"x\"); let y=P(\"y\"); let r=P(\"r\"); ";
    for (check, right, wrong) in [
        // A log with no base is of base 10, and a log to the base e is ln.
        ("log(5, 3)", vec![r"\log_3 5", r"\frac{\ln 5}{\ln 3}", r"\frac{\log 5}{\log 3}"], vec![r"\frac{\log 10}{\log 3}"]),
        ("ln(3)", vec![r"\ln 3", r"\log_e 3", r"\log_{e} 3"], vec![]),
        ("ln(2)/ln(F(26,25))", vec![r"\frac{\ln 2}{\ln 1.04}", r"\frac{\log 2}{\log 1.04}"], vec![]),
        // A power of e that is a fraction.
        ("exp(F(-1,2))", vec![r"e^{-1/2}", r"e^{-\frac{1}{2}}", r"\frac{1}{\sqrt{e}}"], vec![r"e^{-2/4}", r"e^{1/2}"]),
        ("exp(F(3,2))", vec![r"e^{3/2}"], vec![]),
        // The sides of an equation the other way round.
        ("Equation(r, sin(P(\"θ\"))*6)", vec![r"r = 6\sin\theta", r"6\sin\theta = r"], vec![r"r = 6\cos\theta"]),
        // Two letters whose signs are not known under one root stay there together: xy is above zero where both are
        // below it.
        ("root(x^3*y)", vec![r"|x|\sqrt{xy}"], vec![r"x\sqrt{xy}", r"\sqrt{yx^3}"]),
        ("root(x*y)", vec![r"\sqrt{xy}"], vec![r"\sqrt{x}\sqrt{y}"]),
        ("root(x)*root(y)", vec![r"\sqrt{x}\sqrt{y}"], vec![r"\sqrt{xy}"]),
        // √(2E/m) has a value where E and m are both below zero, and √(2E)/√m has none there.
        ("Equation(P(\"E\"), P(\"m\")*P(\"v\")^2/2).solvedFor(\"v\")", vec![r"v = \sqrt{\frac{2E}{m}}"], vec![r"v = \frac{\sqrt{2E}}{\sqrt{m}}", r"v = \frac{\sqrt{2Em}}{m}"]),
        // A letter that comes out whole while something stays under the root would take with it the points where it
        // is 0: √(-8x^2 y) has a value at x = 0 for every y.
        ("root(x^2*y*(-8))", vec![], vec![r"2|x|\sqrt{-2y}"]),
        ("root(x^5*y^2*18)", vec![], vec![r"3x^2|y|\sqrt{2x}"]),
    ] {
        let check = format!("{x}{check}");
        for s in right {
            assert!(key(&check, s), "{check} = {s}");
        }
        for s in wrong {
            assert!(!key(&check, s), "{check} != {s}");
        }
    }
    // Said to be above zero, E and m come out of the root.
    let energy = format!("{x}Equation(P(\"E\"), P(\"m\")*P(\"v\")^2/2).solvedFor(\"v\")");
    for s in [r"v = \sqrt{\frac{2E}{m}}", r"v = \frac{\sqrt{2E}}{\sqrt{m}}", r"v = \frac{\sqrt{2Em}}{m}"] {
        assert!(states(&energy, s, "Em"), "{s}");
    }
    let radius = format!("{x}Equation(P(\"V\"), r^2*P(\"h\")*PI).solvedFor(\"r\")");
    assert!(states(&radius, r"r = \sqrt{\frac{V}{\pi h}}", ""));
    assert!(!states(&radius, r"r = \frac{\sqrt{V}}{\sqrt{\pi h}}", ""));
    for s in [r"r = \frac{\sqrt{V}}{\sqrt{\pi h}}", r"r = \frac{\sqrt{\pi hV}}{\pi h}"] {
        assert!(states(&radius, s, "Vh"), "{s}");
    }
}

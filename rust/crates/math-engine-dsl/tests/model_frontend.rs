//! Tests for Stream A2/A3 model-facing math front end (`model::try_eval`).
use math_engine_core::Value;
use math_engine_dsl::{
    model::{lower_to_dsl, try_eval},
    run,
};

fn ok(src: &str) -> (Value, Option<String>) {
    let out = try_eval(src).unwrap_or_else(|e| panic!("{src}: {e}"));
    (out.value, out.interpreted)
}

fn same_as_strict(model_src: &str, strict_src: &str) {
    let (actual, interpreted) = ok(model_src);
    let expected = run(strict_src, None, None)
        .unwrap_or_else(|e| panic!("strict {strict_src}: {e}"))
        .value;
    assert_eq!(actual, expected, "{model_src} vs {strict_src}");
    if let Some(code) = interpreted {
        // Round-trip check when the lowered program does not rely on runtime `factor(...)` alias.
        if !code.contains("factor(") && !code.ends_with("...") {
            let replayed = run(&code, None, None)
                .unwrap_or_else(|e| panic!("interpreted round-trip failed for {model_src} -> {code}: {e}"))
                .value;
            assert_eq!(replayed, expected, "round-trip mismatch for {model_src} -> {code}");
        }
    }
}

fn refused(src: &str, expected_substrings: &[&str]) {
    let err = try_eval(src)
        .expect_err(&format!("expected refusal for: {src}"))
        .to_string();
    for needle in expected_substrings {
        assert!(
            err.contains(needle),
            "{src}: expected error containing {needle:?}, got: {err}"
        );
    }
}

#[test]
fn bindings_resolve_before_bare_variables() {
    for (model_src, strict_src) in [
        ("let x = 3\n2x + 1", "7"),
        ("let a = 3\na*x^2 + 2x - 1", r#"P("3x^2 + 2x - 1")"#),
        ("let n = 5\nn(n-1)", "20"),
        ("let i = 4\ni^2", "16"),
        ("let e = 2\ne^3 + 1", "9"),
        ("let a = 3\na(x + 1)", r#"3 * (P("x") + 1)"#),
        ("x(x + 1)", r#"P("x") * (P("x") + 1)"#),
        ("2πr", r#"2 * PI * P("r")"#),
        ("let p = x^2 - 4\nsolve(p = 0)", "set(-2, 2)"),
        ("let k = 10\n[k^2 for k in range(1, 4)]", "[1, 4, 9]"),
        ("let r = range(0, 5)\n[k^2 for k in r]", "[0, 1, 4, 9, 16]"),
        ("let m = 2\n(m + 3)(m - 1)", "5"),
    ] {
        same_as_strict(model_src, strict_src);
    }

    // Unbound ambiguous single letters e/i and invalid single-letter calls fail closed.
    refused("e + 1", &["unambiguous variable"]);
    refused("i + 1", &["unambiguous variable"]);
    refused("x()", &["Single-letter variable"]);
    refused("x(1, 2)", &["Single-letter variable"]);
    refused("1/x(x+1)", &["Ambiguous product after division"]);
    refused("foo(3)", &["unknown function 'foo'"]);
    refused("xy", &["unknown identifier 'xy'"]);
    refused("let x = 1\nlet x = 2\nx", &["second value"]);
    refused("let x = 1", &["cannot end with a 'let'"]);
}

#[test]
fn bare_multiline_assignments_and_trailing_binding_repairs() {
    for (model_src, strict_src) in [
        ("x = 3\nx + 1", "4"),
        ("n = 4\nn^2", "16"),
        ("a = 3\nb = 4\na^2 + b^2", "25"),
        ("total = 3 + 4\ntotal * 2", "14"),
        ("(a, b) = (3, 4)\na + b", "7"),
        ("let x = 3\ny = x + 1\ny * 2", "8"),
        ("i = 4\ni^2", "16"),
        ("e = 2\ne^3 + 1", "9"),
        ("a = 3\nx = 10 if a > 0 else 20\nx + 1", "11"),
        ("a = 3\nb = if a > 0 { 10 } else { 20 }\nb + 1", "11"),
        ("a = 3\nok = 1 < a < 5\nok", "true"),
        ("a = 3\nok = a == 3\nok", "true"),
        ("a = 3\nx^2 = a + 1", "set(-2, 2)"),
        ("a = 3\nx = 2x - a", "set(3)"),
        ("x = 5", "set(5)"),
        ("x = 3", "set(3)"),
        ("s = [k^2 for k in range(1, 4)]\nsum(s) + k", r#"P("k") + 14"#),
    ] {
        same_as_strict(model_src, strict_src);
    }

    assert_eq!(ok("x = 3\nx + 1").1.as_deref(), Some("let x = 3\nx + 1"));
    assert_eq!(ok("n = 4\nn^2").1.as_deref(), Some("let n = 4\nn ^ 2"));

    // Valid strict DSL with comparison in let stays on the strict path (no interpreted echo).
    let strict_flag = ok("let flag = 1 < 2\nflag");
    assert_eq!(strict_flag.0, Value::Bool(true));
    assert!(strict_flag.1.is_none());

    refused("x = 3\nx = 4\nx", &["second value"]);
    refused("let x = 3\nx = 4\nx", &["second value"]);
    refused("x = 3\nx = 4", &["already bound"]);
    refused("x = 3\nx = x + 1", &["already bound"]);
    refused("x = 3\ny = x + 1", &["cannot end with a binding 'y = ...'", "put 'y' on the last line"]);
    refused("total = 3 + 4", &["cannot end with a binding 'total = ...'", "put 'total' on the last line"]);
    refused("(a, b) = (3, 4)", &["cannot end with a tuple binding"]);
    refused("PI = 3\nPI + 1", &["already means something"]);
    refused("sum = 5\nsum + 1", &["already means something"]);
    refused("factor = 3\nfactor + 1", &["already means something"]);
    refused("x = y = 3\nx", &["Chained assignment"]);
    refused("2 + 2\n3 + 3", &["does nothing with it"]);
    refused("x = 1 = 2", &["Chained symbolic"]);
    refused("x = 1 < 3", &["Chained symbolic"]);
}

#[test]
fn lazy_if_forms_and_multiline_programs() {
    for (model_src, strict_src) in [
        ("1 if true else 1/0", "1"),
        ("1/0 if false else 2", "2"),
        ("if(true, 1, 1/0)", "1"),
        ("if(false, 1/0, 2)", "2"),
        ("1 if false else 2 if true else 3", "2"),
        ("1 if false else 2 if false else 3", "3"),
        ("let a = 5; let b = 2; a ** b", "25"),
        ("sum(map(range(0, 17), \"n\", if(n == 0, 1, 0)))", "1"),
        ("keep(\"s\", 3 + 4)\n10", "10"),
        ("# comment\n2 ** 5", "32"),
    ] {
        same_as_strict(model_src, strict_src);
    }
    // Strict DSL stays untouched: Python ternary and if(...) still fail in run().
    assert!(run("1 if true else 2", None, None).is_err());
    assert!(run("if(true, 1, 2)", None, None).is_err());
    assert!(run("2 ** 5", None, None).is_err());

    refused("1 if true", &["else"]);
    refused("if(true, 1)", &["3 arguments"]);
    refused("if true { 1 }", &["else"]);
    refused("7 // 2", &["floor(7/2)"]);
    refused("let n = 7\nn // 2", &["floor(n/2)"]);
}

#[test]
fn bounded_comprehensions_and_disallowed_python_constructs() {
    for (model_src, strict_src) in [
        ("[k^2 for k in range(1, 5)]", "[1, 4, 9, 16]"),
        ("[k for k in range(0, 10) if mod(k, 2) == 0]", "[0, 2, 4, 6, 8]"),
        ("[k for k in range(0, 10) if 2 <= k < 6]", "[2, 3, 4, 5]"),
        ("sum(k^2 for k in range(1, 5))", "30"),
        ("prod(k for k in range(1, 6))", "120"),
        ("len(k for k in range(1, 10) if mod(k, 3) == 0)", "3"),
        ("min(k^2 - 4*k for k in range(0, 5))", "-4"),
        ("max(k^2 - 4*k for k in range(0, 5))", "0"),
        ("[n if n > 0 else -n for n in [-2, 0, 3]]", "[2, 0, 3]"),
    ] {
        same_as_strict(model_src, strict_src);
    }

    refused("[a + b for a in range(0, 3) for b in range(0, 3)]", &["Only one 'for' clause"]);
    refused("sum(a + b for a in range(0, 3) for b in range(0, 3))", &["Only one 'for' clause"]);
    refused("[k for k in range(0, 5) if k = 2]", &["'=='"]);
    refused("for i in range(5): i", &["Loops"]);
    refused("while true: 1", &["Loops"]);
    refused("def f(x): x", &["User-defined functions"]);
    refused("import math", &["Imports"]);
    refused("let x = 1\nx += 2\nx", &["Mutation"]);
    refused(
        "sum(len(filter(range(-100, 101), \"y\", x == y)) for x in range(-100, 101))",
        &["step limit exceeded", "sigma"],
    );
    // Lowered AST expansion cap (each chained inequality expands >2x its token count).
    let wide = format!("[{}]", vec!["1 < x <= 2"; 100].join(", "));
    refused(&wide, &["AST nodes"]);
    // Deeply chained expressions fail closed cleanly instead of overflowing the stack.
    let deep = vec!["x"; 350].join(" + ");
    refused(&deep, &["32 levels"]);
}

#[test]
fn factor_alias_log_hint_and_error_precedence() {
    same_as_strict("factor(12)", "primes(12)");
    same_as_strict("factor(2047)", "primes(2047)");
    same_as_strict("factor(x^2 - 9)", r#"P("x^2 - 9").factored()"#);
    same_as_strict("let n = 2047\nfactor(n)", "primes(2047)");
    same_as_strict("let p = x^2 - 4\nfactor(p)", r#"P("x^2 - 4").factored()"#);

    // Strict DSL still refuses factor.
    assert!(run("factor(12)", None, None).is_err());
    assert!(run(r#"factor(P("x^2 - 9"))"#, None, None).is_err());

    refused("factor(1/2)", &["nonnegative integer or a polynomial"]);
    refused(r#"factor("abc")"#, &["nonnegative integer or a polynomial"]);
    refused("log(8)", &["ln(x)", "log(x, 10)"]);
    refused("float(1/3)", &["unknown function 'float'", "round("]);
    refused("print(2)", &["unknown function 'print'", "keep("]);
}

#[test]
fn chained_comparisons_relations_and_systems() {
    for (model_src, strict_src) in [
        ("1 < 2 < 3", "true"),
        ("1 < 3 < 2", "false"),
        ("1 < x < 3", r#"P("x").where(">", 1).and(P("x").where("<", 3))"#),
        ("-2 < x <= 5", r#"P("x").where(">", -2).and(P("x").where("<=", 5))"#),
        ("solve(1 < x <= 4)", r#"P("x").where(">", 1).and(P("x").where("<=", 4))"#),
        ("x^2 = 4", "set(-2, 2)"),
        ("solve(x^2 = 4)", "set(-2, 2)"),
        ("solve(-6x - 8 >= 16)", r#"solve_ineq(P("x"), -4, "<=")"#),
        ("solve([3x - 3y == 0, -x - 5y == -48])", "Point(8, 8)"),
        ("solve([2x - 2y = 12, 4x + 5y = 24], [y, x])", "Point(0, 6)"),
        ("solve({2x - 2y = 12, 4x + 5y = 24})", "Point(6, 0)"),
        ("d/dx(x^3 + 2x)", r#"P("3x^2 + 2")"#),
        ("derivative(4x^4 - 6x^3 - 8x^2 + 6x + 3)", r#"P("16x^3 - 18x^2 - 16x + 6")"#),
    ] {
        same_as_strict(model_src, strict_src);
    }

    assert!(run("1 < 2 < 3", None, None).is_err());
    refused("1 = 2 = 3", &["Chained equality"]);
    refused("1 < x = 3", &["Chained symbolic"]);
    refused("if x = 2 { 1 } else { 0 }", &["'=='"]);
}

#[test]
fn domain_and_precedence_parity_with_strict_dsl() {
    same_as_strict("-x^2", r#"-(P("x")^2)"#);
    same_as_strict("2^3^2", "512");
    same_as_strict("2 ** 3 ** 2", "512");
    same_as_strict("(x^2 - 1) / (x - 1)", r#"P("x^2 - 1") / P("x - 1")"#);
    same_as_strict("solve((ln(x) + x).derivative())", r#"solve((ln(P("x")) + P("x")).derivative())"#);
    same_as_strict("abs(x^2).derivative().at(0)", "0");
    assert!(try_eval("ln(x).derivative().at(-1)").is_err());
    assert!(try_eval("abs(x).derivative().at(0)").is_err());
    assert!(try_eval("1/2x").is_err());
    assert!(try_eval("6÷2(1+2)").is_err());
    assert!(try_eval("2^3x").is_err());
    assert!(try_eval("√2x").is_err());
    assert!(try_eval("0^0").is_err());
    assert!(try_eval("√-1").is_err());

    // Strict DSL input omits `interpreted`.
    let strict_out = try_eval("solve(P(1, -5, 6))").unwrap();
    assert!(strict_out.interpreted.is_none());

    // Lowered input echoes canonical DSL.
    let lowered = lower_to_dsl("1 < x <= 4").unwrap();
    assert!(lowered.contains("solve_ineq") && lowered.contains(".and("), "{lowered}");
}

#[test]
fn linear_systems_3x3_unique_parametric_and_inconsistent() {
    // Exact eval refusal example.
    same_as_strict(
        "solve([67x + 27y + 49z = -741, -25x - 86y - 91z = -959, -85x - 73y + 18z = -681])",
        "solve_linear(Matrix([[67, 27, 49], [-25, -86, -91], [-85, -73, 18]]), [-741, -959, -681])",
    );
    // Alternate surface forms for 3x3 unique.
    for form in [
        "solve([x + y + z = 6, 2x - y + z = 3, x + 2y - z = 2])",
        "solve(x + y + z = 6, 2x - y + z = 3, x + 2y - z = 2)",
        "solve({x + y + z = 6, 2x - y + z = 3, x + 2y - z = 2})",
        "solve(x + y + z = 6 and 2x - y + z = 3 and x + 2y - z = 2)",
    ] {
        same_as_strict(form, "[1, 2, 3]");
    }
    same_as_strict(
        "solve([x + y + z = 6, 2x - y + z = 3, x + 2y - z = 2], [z, y, x])",
        "[3, 2, 1]",
    );
    same_as_strict(
        "let (x, y, z) = solve([x + y + z = 6, 2x - y + z = 3, x + 2y - z = 2])\nx + y + z",
        "6",
    );
    // Augmented matrix inside a multiline program still works.
    same_as_strict(
        "a = 1\nsolve([[a, 1, 1, 6], [2, -1, 1, 3], [1, 2, -1, 2]])",
        "[1, 2, 3]",
    );
    // Parametric (rank 2 -> 1 free parameter; rank 1 -> 2 free parameters).
    same_as_strict(
        "solve([x + y + z = 6, 2x + 2y + 2z = 12, x - y = 1])",
        "solve([[1, 1, 1, 6], [2, 2, 2, 12], [1, -1, 0, 1]])",
    );
    let rank2_conds = try_eval("solve([x + y + z = 6, 2x + 2y + 2z = 12, x - y = 1])")
        .unwrap()
        .value
        .conditions();
    assert!(rank2_conds.iter().any(|c| c.contains("infinitely many")), "{rank2_conds:?}");

    same_as_strict(
        "solve([x + y + z = 3, 2x + 2y + 2z = 6, -x - y - z = -3])",
        "solve([[1, 1, 1, 3], [2, 2, 2, 6], [-1, -1, -1, -3]])",
    );
    // Inconsistent 3x3 -> empty set.
    same_as_strict(
        "solve([x + y + z = 6, 2x + 2y + 2z = 13, x - y = 1])",
        "set()",
    );
    // Refusals: overdetermined, mismatched explicit vars, nonlinear.
    refused("solve([x + y = 3, x - y = 1, x = 2])", &["2 to 16 linear equations"]);
    refused("solve([x + y + z = 6, 2x - y + z = 3, x + 2y - z = 2], [x, y])", &["2 to 16 linear equations"]);
    refused("solve([x*y + z = 6, 2x - y + z = 3, x + 2y - z = 2])", &["linear"]);
}

#[test]
fn integration_signatures_and_variable_validation() {
    for form in [
        "integrate(3x^2 + 1, x, 1/3, 5/2)",
        "integral(3x^2 + 1, x, 1/3, 5/2)",
        "integrate(3x^2 + 1, 1/3, 5/2)",
        "integrate(3x^2 + 1, (x, 1/3, 5/2))",
        "integral(3x^2 + 1, 1/3, 5/2)",
        r#"P("3x^2 + 1").integral(1/3, 5/2)"#,
        r#"integrate(P("3x^2 + 1"), "x", 1/3, 5/2)"#,
        r#"integral(P("3x^2 + 1"), "x", 1/3, 5/2)"#,
    ] {
        same_as_strict(form, "3835/216");
    }
    same_as_strict("integrate(a*x^2, x, 0, 3)", r#"9 * P("a")"#);
    same_as_strict("integrate(5, x, 1, 4)", "15");
    same_as_strict("let x = 2\nintegrate(x^2, x, 0, x)", "8/3");
    same_as_strict("integrate(3x^2 + 1, x)", r#"P("x^3 + x")"#);
    same_as_strict("integrate(sin(x), x)", r#"-cos(P("x"))"#);
    same_as_strict("integrate(3x^2 + 1)", r#"P("x^3 + x")"#);

    // P(...).integral() still preserves + C.
    let prim = try_eval(r#"P("3x^2 + 1").integral()"#).unwrap().value;
    assert!(prim.to_string().contains("+ C"), "{prim}");

    // Variable validation surfaces directly without masking.
    refused("integrate(x^2, 2, 0, 1)", &["integration variable must be a single letter"]);
    refused("integral(x^2, 2, 0, 1)", &["integration variable must be a single letter"]);
    refused(r#"integrate(x^2, "xy", 0, 1)"#, &["integration variable must be a single letter"]);
    refused("integrate(x^2, PI, 0, 1)", &["integration variable must be a single letter"]);
    refused("integrate(x^2, 2)", &["integration variable must be a single letter"]);
    refused("integrate(x^2, (2, 0, 1))", &["integration variable must be a single letter"]);

    // Domain/divergence checks preserved.
    assert!(try_eval("integrate(1/x, x, -1, 1)").is_err());
    assert!(try_eval("integrate(ln(x).derivative(), x, -2, -1)").is_err());
}

#[test]
fn subs_method_alias_and_validation() {
    same_as_strict("(3x^2 + 1).subs(x, 2)", "13");
    same_as_strict(r#"P("3x^2 + 1").subs("x", 2)"#, "13");
    same_as_strict("anti = integrate(3x^2 + 1, x)\nanti.subs(x, 5/2) - anti.subs(x, 1/3)", "3835/216");
    same_as_strict("(x^2 + y).subs(x, 3)", r#"P("y") + 9"#);
    same_as_strict("(x^2 + 2*x*y + y).subs(x, 3, y, 4)", "37");
    same_as_strict("(x^2 + y).subs([(x, 3), (y, 4)])", "13");
    same_as_strict("(x + y).subs(x, y + 1)", r#"2 * P("y") + 1"#);
    same_as_strict("sin(x).subs(x, PI/6)", "1/2");

    assert!(try_eval("ln(x).derivative().subs(x, -1)").is_err());
    assert!(try_eval("((x^2 - 1)/(x - 1)).subs(x, 1)").is_err());

    refused("(x^2).subs()", &[".subs takes"]);
    refused("(x^2).subs(x)", &[".subs takes"]);
    refused("(x^2).subs(2, 3)", &["variable must be a single letter"]);
    refused("(x + y).subs(x, 1, x, 2)", &["duplicate variable"]);
}

#[test]
fn keep_multi_pair_format_validation_and_rounding_hints() {
    let multi = try_eval(r#"keep("a", 3 + 4, "b", 5 * 6)"#).unwrap();
    assert_eq!(multi.value, run("(7, 30)", None, None).unwrap().value);
    assert_eq!(multi.kept.get("a").unwrap().formatted, "7");
    assert_eq!(multi.kept.get("b").unwrap().formatted, "30");

    same_as_strict("let (a, b) = keep(\"a\", 3 + 4, \"b\", 5 * 6)\na + b", "37");
    let three = try_eval(r#"keep("a", 1, "b", 2, "c", 3)"#).unwrap();
    assert_eq!(three.kept.len(), 3);

    let dec = try_eval(r#"keep("a", 1/2, "decimal")"#).unwrap();
    assert_eq!(dec.kept.get("a").unwrap().formatted, "0.5");
    let rounded = try_eval(r#"keep("a", round(1/3, 2), "decimal")"#).unwrap();
    assert_eq!(rounded.kept.get("a").unwrap().formatted, "0.33");

    refused(r#"keep("a", 1/2, "bad")"#, &["unknown format", "decimal", "money", "repeating"]);
    refused(r#"keep("a", 1/2, 2)"#, &["third argument must be a format string", "decimal", r#"keep("a", v1, "b", v2)"#]);
    refused(r#"keep("a", 1, "b", 2, "decimal")"#, &["name/value pairs", "decimal"]);
    refused(r#"keep("a", 1/3, "decimal")"#, &["round(", "round(expr, 2)"]);
    refused(r#"keep("a", 1/3, "money")"#, &["round to 2 places", "round(expr, 2)"]);
    refused(r#"keep("a", 1, "a", 2)"#, &["two values"]);
}

#[test]
fn after_exact_safe_frontend_fixes() {
    // 1. Top-level comma tuple.
    same_as_strict(
        "factor(5014), factor(4145), factor(632), factor(7966)",
        "(primes(5014), primes(4145), primes(632), primes(7966))",
    );
    same_as_strict("1 + 2, 3 * 4", "(3, 12)");
    // Thousands commas at depth 0 are refused instead of splitting into tuples; inside calls they stay args.
    refused("1,000", &["commas inside numbers", "1000"]);
    refused("1,234 + 5", &["commas inside numbers"]);
    same_as_strict("gcd(1,234)", "1");

    // 2. Comma-separated bindings.
    same_as_strict(
        "x = 11471305/950006, y = 9450419/950006, z = 1004332/475003, x + y + z",
        "11465194/475003",
    );
    same_as_strict("x = 1, y = 2, x + y, x - y", "(3, -1)");
    refused("x = 1, y = 2", &["cannot end with a binding"]);
    refused("1 + 2, x = 3", &["Put bindings before value expressions"]);
    refused("x = 1, x = 2, x", &["second value"]);

    // 3. 1-arg reduce(expr) identity wrapper (strict DSL stays closed with hint).
    same_as_strict(
        "reduce(-1564705/289012 + 179129/72253 - 478163/289012)",
        "-331588/72253",
    );
    let red_hole = try_eval("reduce((x^2 - 1)/(x - 1))").unwrap().value.conditions();
    assert!(red_hole.iter().any(|c| c.contains("x ≠ 1")), "{red_hole:?}");
    let strict_red = run("reduce(6/8)", None, None).unwrap_err().to_string();
    assert!(
        strict_red.contains("unknown function 'reduce'")
            && strict_red.contains("simplify automatically")
            && strict_red.contains("sum(")
            && strict_red.contains("round(")
            && strict_red.contains("P("),
        "{strict_red}"
    );
    refused("reduce(1, 2)", &["unknown function 'reduce'", "sum(", "round(", "P("]);

    // 4. 1-equation list solve([eq]).
    same_as_strict("solve([x = gcd(1314914195, 1248395379)])", "set(3017)");
    same_as_strict("solve([x^2 - 5x + 6 = 0])", "set(2, 3)");
    same_as_strict("solve([2x + 1 = 7], [x])", "set(3)");
    same_as_strict("solve([2x + 1 = 7], x)", "set(3)");
    assert!(try_eval("solve([x + y = 3])").is_err());
}

#[test]
fn after_exact_refusal_repair_hints() {
    refused(
        "solve([28x + 28y - 93z = 420, 97x - 45y + 47z = 823, 58x - 88y - 52z = -285], x + y + z)",
        &["second argument must be a list", "let (x, y, z) = solve("],
    );
    refused(
        "solve([x + y = 3, x - y = 1]) -> s; s",
        &["Right-arrow assignment ('-> s')", "'s = ...'"],
    );
    refused(
        "s = 1; gcd(725207, 596567); s",
        &["does nothing with it", r#"keep("name", expr)"#, "(a, b)"],
    );
    refused(
        r#"keep(54170 * 1.0865^21, round(54170 * 1.0865^21, 2), "decimal")"#,
        &["quoted string", r#"keep("v", round(expr, 2), "decimal")"#],
    );
}

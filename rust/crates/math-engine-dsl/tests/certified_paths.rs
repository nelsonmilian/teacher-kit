//! Each way of writing a piece of school math runs on the proved checker for it, whatever the syntax: an operator, a
//! method or a helper. A check that comes to the same answer by a path no proved checker sees is certified less than
//! one that does, so each path below names the checker it passed.
use math_engine_core::certify::scope;
use math_engine_core::Value;
use math_engine_dsl::run;

/// The value a check works out, with the proved checkers it passed.
fn worked(source: &str) -> (Value, Vec<String>) {
    let (out, names) = scope(|| run(source, None, None)).unwrap_or_else(|e| panic!("{source}: {e}"));
    (out.unwrap_or_else(|e| panic!("{source}: {e}")).value, names)
}

#[track_caller]
fn passes(source: &str, checkers: &[&str]) {
    let (_, names) = worked(source);
    for checker in checkers {
        assert!(names.iter().any(|n| n == checker), "{source} passed {names:?}, and not {checker}");
    }
}

#[track_caller]
fn gives(source: &str, value: &str) {
    let (got, _) = worked(source);
    assert_eq!(got.to_string(), value, "{source}");
}

#[test]
fn a_difference_of_complex_numbers_or_of_vectors_runs_on_its_own_proved_check() {
    passes("Complex(3, 4) - Complex(1, 2)", &["check_complex_sub"]);
    gives("Complex(3, 4) - Complex(1, 2)", "2 + 2i");
    passes("Vector(3, 4) - Vector(1, 2)", &["check_vec2_op"]);
    gives("Vector(3, 4) - Vector(1, 2)", "<2, 2>");
}

#[test]
fn a_point_or_a_vector_method_runs_on_the_proved_point_and_vector_checks() {
    passes("Point(0, 0).distance(Point(3, 4))", &["check_dist_sq"]);
    gives("Point(0, 0).distance(Point(3, 4))", "5");
    passes("Point(0, 0).midpoint(Point(4, 6))", &["check_midpoint"]);
    passes("Point(0, 0).slope(Point(2, 6))", &["check_slope"]);
    gives("Point(0, 0).slope(Point(2, 6))", "3");
    passes("Vector(1, 2).dot(Vector(3, 4))", &["check_vec2_dot"]);
    passes("Vector(1, 2).cross(Vector(3, 4))", &["check_vec2_cross"]);
    passes("Vector(1, 2).add(Vector(3, 4))", &["check_vec2_op"]);
    passes("Vector(1, 2).sub(Vector(3, 4))", &["check_vec2_op"]);
    passes("Vector(1, 2).times(3)", &["check_vec2_scale"]);
    passes("Vector(3, 4) / 2", &["check_vec2_scale"]);
    gives("Vector(3, 4) / 2", "<3/2, 2>");
    passes("Vector(3, 4).length()", &["check_product"]);
    passes("abs(Vector(3, 4))", &["check_product"]);
    passes("Vector(1, 1).length()", &["check_radical_product"]);
    // A point moved by a vector, and a point less a vector, are translations.
    passes("Point(1, 2).add(Vector(3, 4))", &["check_translate"]);
    passes("Point(1, 2).sub(Vector(3, 4))", &["check_translate"]);
    gives("Point(1, 2).sub(Vector(3, 4))", "(-2, -2)");
}

#[test]
fn a_binomial_probability_runs_on_the_proved_counting_and_probability_checks() {
    for method in ["exactly(2)", "atMost(2)", "atLeast(2)", "between(1, 3)"] {
        passes(&format!("binomial(5, F(1, 2)).{method}"), &["check_perm_comb", "check_prob_event"]);
    }
    gives("binomial(5, F(1, 2)).exactly(2)", "5/16");
    gives("binomial(5, F(1, 2)).atMost(2)", "1/2");
    gives("binomial(5, F(1, 2)).atLeast(2)", "13/16");
    gives("binomial(5, F(1, 2)).between(1, 3)", "25/32");
    // A sure or an impossible success is worked out like any other probability.
    passes("binomial(4, 1).exactly(4)", &["check_perm_comb"]);
    gives("binomial(4, 1).exactly(4)", "1");
    gives("binomial(4, 0).atLeast(1)", "0");
    gives("binomial(4, F(1, 3)).between(3, 1)", "0");
}

#[test]
fn a_claim_about_shapes_names_the_same_checks_every_time_it_runs() {
    let (_, first) = worked(r#"always("square", "rectangle")"#);
    let (_, again) = worked(r#"always("square", "rectangle")"#);
    assert!(!first.is_empty() && first == again, "{first:?} then {again:?}");
    assert!(first.iter().any(|n| n == "check_quad_class"), "{first:?}");
}

#[test]
fn an_exact_root_runs_on_the_proved_power_check() {
    passes("root(27, 3)", &["check_int_pow"]);
    gives("root(27, 3)", "3");
    passes("root(F(16, 81), 4)", &["check_int_pow"]);
    gives("root(-32, 5)", "-2");
    passes("sqrt(0)", &["check_product"]);
    gives("sqrt(0)", "0");
}

#[test]
fn a_singular_matrix_still_has_its_determinant_checked() {
    passes("Matrix([[1, 2], [2, 4]]).det()", &["check_mat2_det"]);
    gives("Matrix([[1, 2], [2, 4]]).det()", "0");
    passes("det(Matrix([[0, 0], [0, 0]]))", &["check_mat2_det"]);
}

#[test]
fn scientific_notation_runs_on_the_proved_scientific_check() {
    passes("scientific(123000).mantissa", &["check_scientific"]);
    gives("scientific(123000).mantissa", "123/100");
    gives("scientific(F(3, 4000)).power", "-4");
}

#[test]
fn division_with_a_remainder_and_divisors_run_on_the_proved_division_checks() {
    passes("divide(17, 5).quotient", &["check_div_rem"]);
    gives("divide(17, 5).remainder", "2");
    passes("divisors(12)", &["check_div_rem"]);
    passes("divides(3, 12)", &["check_div_rem"]);
    gives("divides(5, 12)", "false");
    passes(r#"claim_divisors(12, 1, 4)"#, &["check_div_rem"]);
}

#[test]
fn rounding_up_or_down_and_splitting_an_amount_run_on_the_proved_order_and_unit_checks() {
    passes(r#"rounded(17, 5, "up")"#, &["check_order"]);
    gives(r#"rounded(17, 5, "up")"#, "20");
    passes(r#"rounded(17, 5, "down")"#, &["check_order"]);
    gives(r#"rounded(17, 5, "down")"#, "15");
    passes(r#"Amount(135, "min").as("h", "min")"#, &["check_order"]);
    passes(r#"Amount(41, "in").to("ft")"#, &["check_unit_convert"]);
    gives(r#"Amount(41, "in").to("ft")"#, "41/12");
}

#[test]
fn a_linear_inequality_its_region_and_an_intersection_run_on_the_proved_checks() {
    passes(r#"solve_ineq(2*P("x") - 4, 0, ">")"#, &["check_halfplane", "check_point_on_line"]);
    passes(r#"(2*P("x") - 4).where(">=", 0)"#, &["check_halfplane"]);
    passes(r#"contains(solve_ineq(2*P("x") - 4, 0, ">"), 3)"#, &["check_order"]);
    gives(r#"contains(solve_ineq(2*P("x") - 4, 0, ">"), 2)"#, "false");
    passes(r#"contains(solve_ineq(P("x")^2 - 4, 0, "<"), 1)"#, &["check_interval_mem"]);
    passes("intersect(Interval(0, 5), Interval(3, 8))", &["check_compound_op"]);
    gives("intersect(Interval(0, 5), Interval(3, 8))", "(3, 5)");
}

#[test]
fn a_complex_number_to_the_power_zero_runs_on_the_proved_power_check() {
    passes("Complex(3, 4)^0", &["check_int_pow"]);
    gives("Complex(3, 4)^0", "1");
}

#[test]
fn a_product_of_square_roots_runs_on_the_proved_radical_product_check() {
    passes("sqrt(2) * sqrt(6)", &["check_radical_product"]);
    gives("sqrt(2) * sqrt(6)", "2√3");
}

#[test]
fn equality_of_matrices_intervals_points_vectors_and_polynomials_runs_on_the_proved_equivalence() {
    for source in [
        "Matrix([[1, 2], [3, 4]]) == Matrix([[1, 2], [3, 4]])",
        "Interval(0, 5) == Interval(0, 5)",
        "Point(1, 2) == Point(1, 2)",
        "Vector(1, 2) == Vector(1, 2)",
        r#"P("x*y") == P("y*x")"#,
        "Point(1, 2).eq(Point(1, 2))",
    ] {
        passes(source, &["check_equiv"]);
        gives(source, "true");
    }
    gives("Matrix([[1, 2], [3, 4]]) != Matrix([[1, 2], [3, 5]])", "true");
    gives("Interval(0, 5) == Interval(0, 6)", "false");
    passes("Data([1, 2, 2, 3]).frequency(2)", &["check_equiv"]);
    gives("Data([1, 2, 2, 3]).frequency(2)", "2");
    passes("Data([1, 2, 2, 3]).relativeFrequency(2)", &["check_equiv"]);
    passes("F(1, 2).lt(F(2, 3))", &["check_ordering"]);
}

#[test]
fn lines_where_they_meet_clock_times_and_powers_of_units_run_on_their_proved_checks() {
    passes("Line(Point(0, 0), Point(1, 2))", &["check_point_on_line"]);
    passes("Line(Point(0, 1), 2)", &["check_point_on_line"]);
    passes("Line(Point(3, 1), Point(3, 5))", &["check_point_on_line"]);
    passes(r#"Equation(P("2x+3y"), 12).meets(Equation(P("x-y"), 1))"#, &["check_system_2x2", "check_mat2_det"]);
    gives(r#"Equation(P("2x+3y"), 12).meets(Equation(P("x-y"), 1))"#, "(3, 2)");
    passes(r#"corners([[1, 0, ">=", 0], [0, 1, ">=", 0], [1, 1, "<=", 4]])"#, &["check_system_2x2"]);
    passes("Time(9, 30).add(45)", &["check_elapsed_minutes"]);
    passes("Time(9, 30).sub(45)", &["check_elapsed_minutes"]);
    gives("Time(9, 30).sub(45)", "8:45");
    passes(r#"qty(3, "ft")^2"#, &["check_dim_op"]);
    passes(r#"sqrt(qty(9, "sq ft"))"#, &["check_dim_op"]);
    gives(r#"sqrt(qty(9, "sq ft"))"#, "3 ft");
}

#[test]
fn ratio_and_nested_reciprocal_exclusions_run_on_the_proved_domain_check() {
    passes(r#"solve("ratio", P(1, -5, 6), P(1, -3), 0)"#, &["check_domain_excluded"]);
    gives(r#"solve("ratio", P(1, -5, 6), P(1, -3), 0)"#, "{2}");
    passes(r#"solve(P(1).div(P(1).div(P("x-3"))))"#, &["check_domain_excluded"]);
    gives(r#"solve(P(1).div(P(1).div(P("x-3"))))"#, "{}");
}

#[test]
fn phase5_k8_statistics_curved_measures_finance_and_two_way_run_on_proved_checks() {
    // K8-03: MAD and inclusive/exclusive quartiles.
    passes("mad([2, 4, 4, 4, 5, 5, 7, 9])", &["check_mad", "check_mean"]);
    gives("mad([2, 4, 4, 4, 5, 5, 7, 9])", "3/2");
    passes("Data([1, 2, 3, 4, 5]).mad()", &["check_mad"]);
    passes("Data([1, 2, 3, 4, 5]).iqr()", &["check_quartiles", "check_sorted_median"]);
    gives(r#"Data([1, 2, 3, 4, 5]).iqr("exclusive")"#, "3");
    gives(r#"Data([1, 2, 3, 4, 5]).iqr("inclusive")"#, "2");
    passes(r#"quartiles([1, 2, 3, 4, 5], "inclusive")"#, &["check_quartiles"]);

    // K8-05: Curved measures in exact pi.
    passes("circle_circumference(3)", &["check_circle_measure"]);
    gives("circle_circumference(3)", "6π");
    passes("circle_area(3)", &["check_circle_measure"]);
    gives("circle_area(3)", "9π");
    passes("cylinder_volume(3, 5)", &["check_cylinder_measure"]);
    gives("cylinder_volume(3, 5)", "45π");
    passes("cylinder_surface_area(3, 5)", &["check_cylinder_measure"]);
    gives("cylinder_surface_area(3, 5)", "48π");
    passes("cone_volume(3, 5)", &["check_cone_volume_pi"]);
    gives("cone_volume(3, 5)", "15π");
    passes("sphere_volume(3)", &["check_sphere_measure"]);
    gives("sphere_volume(3)", "36π");
    passes("sphere_surface_area(3)", &["check_sphere_measure"]);
    gives("sphere_surface_area(3)", "36π");

    // K8-02: Simple & compound interest (finance now runtime-enforced!).
    passes("simple_interest(1000, F(5, 100), 3).interest", &["check_simple_interest"]);
    gives("simple_interest(1000, F(5, 100), 3).amount", "1150");
    passes("compound_interest(1000, F(10, 100), 2).amount", &["check_compound_interest"]);
    gives("compound_interest(1000, F(10, 100), 2).interest", "210");
    passes("compound_interest(1000, F(8, 100), 2, 1).amount", &["check_compound_interest"]);
    gives("compound_interest(1000, F(8, 100), 2, 1).amount", "5408/5");

    // K8-08: TwoWay contingency table frequencies.
    passes("TwoWay([[12, 18], [28, 42]]).joint(0, 0)", &["check_two_way_cell", "check_count_sum"]);
    gives("TwoWay([[12, 18], [28, 42]]).joint(0, 0)", "3/25");
    passes("TwoWay([[12, 18], [28, 42]]).rowCond(0, 0)", &["check_two_way_cell"]);
    gives("TwoWay([[12, 18], [28, 42]]).rowCond(0, 0)", "2/5");
    passes("TwoWay([[12, 18], [28, 42]]).colCond(0, 0)", &["check_two_way_cell"]);
    gives("TwoWay([[12, 18], [28, 42]]).colCond(0, 0)", "3/10");
}

#[test]
fn slash_inside_inequality_and_equation_preserves_original_denominator_exclusions() {
    let (slash_ineq, _) = worked(r#"solve_ineq(P("x^2-3x-4")/P("x-4"), 0, ">=")"#);
    let (div_ineq, _) = worked(r#"solve_ineq(P("x^2-3x-4").div(P("x-4")), 0, ">=")"#);
    assert_eq!(slash_ineq, div_ineq);
    assert_eq!(slash_ineq.to_string(), "[-1, 4) ∪ (4, ∞)");
    assert!(slash_ineq.matches_answer("[-1, 4) ∪ (4, ∞)", None, None).unwrap());
    assert!(!slash_ineq.matches_answer("[-1, ∞)", None, None).unwrap());

    let (where_slash, _) = worked(r#"(P("x^2-3x-4")/P("x-4")).where(">=", 0)"#);
    let (where_div, _) = worked(r#"P("x^2-3x-4").div(P("x-4")).where(">=", 0)"#);
    assert_eq!(where_slash, where_div);
    assert_eq!(where_slash.to_string(), "[-1, 4) ∪ (4, ∞)");

    gives(
        "let x = P(\"x\")\nsolve_ineq((x^2-3*x-4)/(x-4), 0, \">=\")",
        "[-1, 4) ∪ (4, ∞)",
    );
    gives(
        r#"solve_ineq(P("x-5")/P("x+3"), 2, "<=")"#,
        "(-∞, -11] ∪ (-3, ∞)",
    );
    gives(
        r#"solve_ineq(P("(x-1)(x-4)")/P("(x+2)(x-4)"), 0, ">=")"#,
        "(-∞, -2) ∪ [1, 4) ∪ (4, ∞)",
    );

    let err_slash = run(r#"Equation(P("x^2-16")/P("x-4"), 8).solvedFor("x")"#, None, None)
        .unwrap_err()
        .to_string();
    assert!(err_slash.contains("makes an original denominator zero"), "{err_slash}");

    let err_plain = run(r#"(P("x")+4)/(P("x")+3)"#, None, None)
        .unwrap_err()
        .to_string();
    assert!(err_plain.contains("nonzero remainder"), "{err_plain}");
}

#[test]
fn quotient_stored_in_let_and_aliases_preserves_excluded_denominator() {
    // m1 / m4 / m13 / m14: solve_ineq via let, alias, and arithmetic
    for expr in [
        "let q = P(\"x^2-3x-4\")/P(\"x-4\")\nsolve_ineq(q, 0, \">=\")",
        "let q = P(\"x^2-3x-4\")/P(\"x-4\")\nlet r = q\nsolve_ineq(r, 0, \">=\")",
        "let q = P(\"x^2-3x-4\")/P(\"x-4\")\nlet r = q * 2\nsolve_ineq(r, 0, \">=\")",
        r#"solve_ineq(P("x^2-3x-4")/P("x-4") + 0, 0, ">=")"#,
        r#"solve_ineq(1 * (P("x^2-3x-4")/P("x-4")), 0, ">=")"#,
        r#"solve_ineq(0, P("x^2-3x-4")/P("x-4"), "<=")"#,
    ] {
        let (val, _) = worked(expr);
        assert_eq!(val.to_string(), "[-1, 4) ∪ (4, ∞)", "{expr}");
        assert!(val.matches_answer("[-1, 4) ∪ (4, ∞)", None, None).unwrap(), "{expr}");
        assert!(!val.matches_answer("[-1, ∞)", None, None).unwrap(), "{expr}");
    }

    // m5 / n7: .where via let and alias
    for expr in [
        "let q = P(\"x^2-3x-4\")/P(\"x-4\")\nq.where(\">=\", 0)",
        "let q = P(\"x^2-3x-4\")/P(\"x-4\")\nlet r = q\nr.where(\">=\", 0)",
    ] {
        let (val, _) = worked(expr);
        assert_eq!(val.to_string(), "[-1, 4) ∪ (4, ∞)", "{expr}");
        assert!(val.matches_answer("[-1, 4) ∪ (4, ∞)", None, None).unwrap(), "{expr}");
        assert!(!val.matches_answer("[-1, ∞)", None, None).unwrap(), "{expr}");
    }

    // n1 / n2 + paired positive root: solve(q - c) via let
    let (empty_sol, _) = worked("let q = P(\"x^2-16\")/P(\"x-4\")\nsolve(q - 8)");
    assert_eq!(empty_sol.to_string(), "{}");
    assert!(empty_sol.matches_answer("∅", None, None).unwrap());
    assert!(!empty_sol.matches_answer("4", None, None).unwrap());

    let (valid_sol, _) = worked("let q = P(\"x^2-16\")/P(\"x-4\")\nsolve(q - 10)");
    assert_eq!(valid_sol.to_string(), "{6}");
    assert!(valid_sol.matches_answer("6", None, None).unwrap());
    assert!(!valid_sol.matches_answer("4", None, None).unwrap());

    // m8 + paired positive root: Equation(q, c).solvedFor("x") via let
    let err_eq = run("let q = P(\"x^2-16\")/P(\"x-4\")\nEquation(q, 8).solvedFor(\"x\")", None, None)
        .unwrap_err()
        .to_string();
    assert!(err_eq.contains("makes an original denominator zero"), "{err_eq}");

    let (valid_eq, _) = worked("let q = P(\"x^2-16\")/P(\"x-4\")\nEquation(q, 10).solvedFor(\"x\")");
    assert_eq!(valid_eq.to_string(), "x = 6");
    assert!(valid_eq.matches_answer("x = 6", None, None).unwrap());
    assert!(!valid_eq.matches_answer("x = 4", None, None).unwrap());

    // m11: standalone exact polynomial division still formats and matches quotient
    let (div_val, _) = worked(r#"P("x^2-3x-4")/P("x-4")"#);
    assert_eq!(div_val.to_string(), "x + 1");
    assert!(div_val.matches_answer("1 + x", None, None).unwrap());
    assert!(!div_val.matches_answer("x - 1", None, None).unwrap());
}

#[test]
fn division_contract_rules_and_f1_f2_controls() {
    // F1: ambiguous == and != on slash quotient with exclusions MUST refuse (never silently return false).
    for expr in [
        r#"let a = P("x^2+5x+6")/P("x+2"); a == P("x+3")"#,
        r#"let a = P("x^2+5x+6")/P("x+2"); a != P("x+3")"#,
        r#"let a = P("x^2+5x+6")/P("x+2"); a * P("x+2") == P("x^2+5x+6")"#,
    ] {
        let err = run(expr, None, None).unwrap_err().to_string();
        assert!(err.contains(".quotient") && err.contains(".eq"), "{expr}: {err}");
    }
    gives(r#"let a = P("x^2+5x+6").quotient(P("x+2")); if a == P("x+3") { "yes" } else { "no" }"#, "yes");
    gives(r#"(P("x^2+5x+6")/P("x+2")).eq(P("x+3"))"#, "false");
    gives(r#"(P("x^2+5x+6")/P("x+2")).eq(P("x^2+5x+6").div(P("x+2")))"#, "true");
    assert!(run(r#"(P("x^2+5x+6")/P("x+2")).at(-2)"#, None, None).is_err());
    gives(r#"solve(P("x^2+5x+6")/P("x+2") - 1)"#, "{}");
    gives(r#"solve(P("x^2+5x+6")/P("x+2") - 5)"#, "{2}");

    // Nonzero remainder still points to .div and .dividedBy
    let err_rem = run(r#"(P("x")+4)/(P("x")+3)"#, None, None).unwrap_err().to_string();
    assert!(err_rem.contains(".div") && err_rem.contains(".dividedBy"), "{err_rem}");

    // Multivariate exact division preserved with excluded domain at .at
    gives(r#"(P("x^2-y^2")/P("x-y")).factored()"#, "x + y");
    assert!(run(r#"(P("x^2-y^2")/P("x-y")).at(record("x",2,"y",2))"#, None, None).is_err());

    // F2 polynomial-structure methods on reduced exact quotient
    gives(r#"(P("x^2+5x+6")/P("x+2")).coef(0)"#, "3");
    gives(r#"(P("x^2+5x+6")/P("x+2")).degree()"#, "1");
    gives(r#"(P("x^2+5x+6")/P("x+2")).leading()"#, "1");
    gives(r#"(P("x^2+5x+6")/P("x+2")).constant()"#, "3");
    gives(r#"(P("x^2+5x+6")/P("x+2")).termCount()"#, "2");
    assert!(run(r#"(P("x^2+5x+6")/P("x+2")).dividedBy(P("x+1"))"#, None, None).is_ok());
    assert!(run(r#"Product(P("x^2+5x+6")/P("x+2"), P("x+1"))"#, None, None).is_ok());
    assert!(run(r#"Inequality(P("x^2+5x+6")/P("x+2"), ">=", 0)"#, None, None).is_ok());
    assert!(run(r#"let q = P("x^2+5x+6")/P("x+2"); Inequality(q, ">=", 0)"#, None, None).is_ok());

    // F2 .vertex: refuse when vertex lies at excluded x; allow when hole is elsewhere
    for bad_v in [
        r#"(P("x^3")/P("x")).vertex()"#,
        r#"((P("x")-2)^3/(P("x")-2)).vertex()"#,
    ] {
        let err = run(bad_v, None, None).unwrap_err().to_string();
        assert!(err.contains("excluded point") && err.contains(".quotient"), "{bad_v}: {err}");
    }
    gives(r#"(P("24x-6x^2").antiderivative()/P("x")).vertex().y"#, "18");

    // F2 claim: refuse when excluded point lies inside domain; support "nonzero" checking both sides
    for bad_c in [
        r#"claim(P("x")/P("x"), "=", P(1), "real")"#,
        r#"claim(P("x")/P("x"), "=", P(1), "nonnegative")"#,
        r#"claim(P("x^2-1")/P("x-1"), "=", P("x+1"), "nonzero")"#,
        r#"let f=P("5x-9"); claim((f.at(record("x",P("x+h")))-f)/P("h"), "=", P(5), "real")"#,
    ] {
        assert!(run(bad_c, None, None).is_err(), "expected refusal: {bad_c}");
    }
    gives(r#"claim(P(3/2,-3,0,0)/P(3/2,0), "=", P("x^2-2"), "positive")"#, "sometimes");

    // Mixed-variable single-domain ambiguity guard (nonzero claim pair 8)
    for mixed in [
        r#"let f=P("x^2"); let q=(f.at(record("x",P("x+h")))-f)/P("h"); claim(q,"=",P("h"),"nonzero")"#,
        r#"let f=P("x^2"); let q=(f.at(record("x",P("x+h")))-f)/P("h"); claim(q,"=",P("x"),"nonzero")"#,
        r#"claim((P("x")*P("h"))/P("h"), "=", P(0), "nonzero")"#,
    ] {
        let err = run(mixed, None, None).unwrap_err().to_string();
        assert!(
            err.contains("one domain") && err.contains("every letter") && err.contains(".top()") && !err.contains(".quotient("),
            "{mixed}: {err}"
        );
    }
    gives(r#"let f=P("x^2"); let q=(f.at(record("x",P("x+h")))-f)/P("h"); claim(q.top(),"=",P("h"),"real")"#, "sometimes");
    gives(r#"let f=P("x^2"); let q=(f.at(record("x",P("x+h")))-f)/P("h"); claim(q.top(),"=",P("h"),"nonzero")"#, "never");
    gives(r#"let f=P("x^2"); let q=(f.at(record("x",P("x+h")))-f)/P("h"); claim(q,"=",P("2x"),"nonzero")"#, "never");
    gives(r#"let f=P("5x-9"); claim((f.at(record("x",P("x+h")))-f)/P("h"), "=", P(5), "nonzero")"#, "always");
    gives(r#"claim((P("x")*P("h"))/P("h"), "=", P("x"), "nonzero")"#, "always");
    gives(r#"claim(P("h"), ">", P(0), "nonzero")"#, "sometimes");
    gives(r#"claim(P("h")^2, ">", P(0), "nonzero")"#, "always");
}

#[test]
fn singular_systems_run_on_check_dot_eq() {
    passes("solve([[1,1,2],[2,2,4]])", &["check_dot_eq"]);
    gives("solve([[1,1,2],[2,2,4]])", "(t, -t + 2)");
    passes("solve([[1,1,2],[2,2,5]])", &["check_dot_eq"]);
    gives("solve([[1,1,2],[2,2,5]])", "{}");
    passes(r#"Equation(P("2x+3y"), 12).meets(Equation(P("x-y"), 1))"#, &["check_system_2x2", "check_mat2_det"]);
}

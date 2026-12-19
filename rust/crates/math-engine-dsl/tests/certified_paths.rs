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

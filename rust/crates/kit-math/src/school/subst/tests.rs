//! Tests for parameterized rational expression evaluation, relations and missing values.
use super::*;

fn q(n: u128, d: u128) -> Ratio {
    from_u128_pair(n, d)
}

fn lit(n: u128, d: u128) -> SubstExpr {
    SubstExpr::Lit(n, d)
}

fn var(idx: usize) -> SubstExpr {
    SubstExpr::Var(idx)
}

fn neg(inner: SubstExpr) -> SubstExpr {
    SubstExpr::Neg(Box::new(inner))
}

fn add(left: SubstExpr, right: SubstExpr) -> SubstExpr {
    SubstExpr::Add(Box::new(left), Box::new(right))
}

fn sub(left: SubstExpr, right: SubstExpr) -> SubstExpr {
    SubstExpr::Sub(Box::new(left), Box::new(right))
}

fn mul(left: SubstExpr, right: SubstExpr) -> SubstExpr {
    SubstExpr::Mul(Box::new(left), Box::new(right))
}

fn div(left: SubstExpr, right: SubstExpr) -> SubstExpr {
    SubstExpr::Div(Box::new(left), Box::new(right))
}

fn eval_ok(expr: SubstExpr, env: &[Ratio]) -> Ratio {
    match eval_subst(expr, env) {
        Ok(v) => v,
        Err(_) => panic!("expected Ok"),
    }
}

fn eval_is_err(expr: SubstExpr, env: &[Ratio]) -> bool {
    match eval_subst(expr, env) {
        Ok(_) => false,
        Err(_) => true,
    }
}

fn rel_ok(lhs: SubstExpr, op: RelOp, rhs: SubstExpr) -> bool {
    match check_relation_subst(lhs, op, rhs, &[]) {
        Ok(truth) => truth,
        Err(_) => panic!("expected Ok"),
    }
}

#[test]
fn eval_subst_evaluates_parameterized_expression() {
    // 2*x + y/3 on x = 3/2, y = 9 is 3 + 3 = 6.
    let env = [q(3, 2), q(9, 1)];
    let expr = add(mul(lit(2, 1), var(0)), div(var(1), lit(3, 1)));
    assert!(eval_ok(expr, &env) == q(6, 1));

    // A variable reads its environment entry unchanged.
    let one = [q(3, 2)];
    assert!(eval_ok(var(0), &one) == q(3, 2));

    // Unary negation and subtraction.
    assert!(eval_ok(neg(lit(3, 4)), &[]) == -q(3, 4));
    assert!(eval_ok(sub(lit(5, 1), lit(2, 1)), &[]) == q(3, 1));
}

#[test]
fn eval_subst_refuses_bad_literals_variables_and_division_by_zero() {
    // Out-of-bounds variable.
    assert!(eval_is_err(var(5), &[q(1, 1)]));
    // Zero-denominator literal.
    assert!(eval_is_err(lit(1, 0), &[]));
    // Zero-denominator environment entry.
    assert!(eval_is_err(var(0), &[q(1, 0)]));
    // Division by zero: 1 / (x - x).
    let env = [q(1, 2)];
    assert!(eval_is_err(div(lit(1, 1), sub(var(0), var(0))), &env));
}

#[test]
fn check_relation_subst_covers_all_six_operators() {
    assert!(rel_ok(lit(3, 1), RelOp::Eq, lit(3, 1)));
    assert!(!rel_ok(lit(3, 1), RelOp::Eq, lit(4, 1)));

    assert!(rel_ok(lit(3, 1), RelOp::Ne, lit(4, 1)));
    assert!(!rel_ok(lit(3, 1), RelOp::Ne, lit(3, 1)));

    assert!(rel_ok(lit(3, 1), RelOp::Lt, lit(4, 1)));
    assert!(!rel_ok(lit(3, 1), RelOp::Lt, lit(3, 1)));
    assert!(!rel_ok(lit(4, 1), RelOp::Lt, lit(3, 1)));

    assert!(rel_ok(lit(3, 1), RelOp::Le, lit(4, 1)));
    assert!(rel_ok(lit(3, 1), RelOp::Le, lit(3, 1)));
    assert!(!rel_ok(lit(4, 1), RelOp::Le, lit(3, 1)));

    assert!(rel_ok(lit(4, 1), RelOp::Gt, lit(3, 1)));
    assert!(!rel_ok(lit(4, 1), RelOp::Gt, lit(4, 1)));
    assert!(!rel_ok(lit(3, 1), RelOp::Gt, lit(4, 1)));

    assert!(rel_ok(lit(4, 1), RelOp::Ge, lit(3, 1)));
    assert!(rel_ok(lit(4, 1), RelOp::Ge, lit(4, 1)));
    assert!(!rel_ok(lit(3, 1), RelOp::Ge, lit(4, 1)));

    // Negative and unreduced fractions compare by value.
    assert!(rel_ok(neg(lit(3, 4)), RelOp::Lt, lit(1, 3)));
    assert!(rel_ok(lit(2, 4), RelOp::Eq, lit(3, 6)));
}

#[test]
fn check_relation_subst_reports_domain_errors_on_either_side() {
    let env = [q(2, 1)];

    // Left side divides by zero.
    assert!(matches!(
        check_relation_subst(
            div(lit(1, 1), sub(var(0), var(0))),
            RelOp::Eq,
            lit(3, 1),
            &env
        ),
        Err(_)
    ));

    // Right side divides by zero.
    assert!(matches!(
        check_relation_subst(
            lit(3, 1),
            RelOp::Eq,
            div(lit(1, 1), sub(var(0), var(0))),
            &env
        ),
        Err(_)
    ));

    // A zero-denominator literal on either side is an error too, never Ok(false).
    assert!(matches!(
        check_relation_subst(lit(1, 0), RelOp::Ne, lit(2, 1), &env),
        Err(_)
    ));
    assert!(matches!(
        check_relation_subst(lit(2, 1), RelOp::Lt, lit(1, 0), &env),
        Err(_)
    ));
}

#[test]
fn check_missing_checks_all_four_operations_in_all_positions() {
    // Add: left + right = result.
    assert!(check_missing(ArithOp::Add, &q(2, 1), &q(3, 1), &q(5, 1)));
    // Unknown left, right or result: a wrong candidate is refused.
    assert!(!check_missing(ArithOp::Add, &q(1, 1), &q(3, 1), &q(5, 1)));
    assert!(!check_missing(ArithOp::Add, &q(2, 1), &q(4, 1), &q(5, 1)));
    assert!(!check_missing(ArithOp::Add, &q(2, 1), &q(3, 1), &q(6, 1)));

    // Sub: left - right = result.
    assert!(check_missing(ArithOp::Sub, &q(7, 1), &q(3, 1), &q(4, 1)));
    assert!(!check_missing(ArithOp::Sub, &q(1, 1), &q(3, 1), &q(4, 1)));
    assert!(!check_missing(ArithOp::Sub, &q(7, 1), &q(1, 1), &q(4, 1)));
    assert!(!check_missing(ArithOp::Sub, &q(7, 1), &q(3, 1), &q(1, 1)));

    // Mul: left * right = result.
    assert!(check_missing(ArithOp::Mul, &q(2, 1), &q(3, 1), &q(6, 1)));
    assert!(!check_missing(ArithOp::Mul, &q(1, 1), &q(3, 1), &q(6, 1)));
    assert!(!check_missing(ArithOp::Mul, &q(2, 1), &q(1, 1), &q(6, 1)));
    assert!(!check_missing(ArithOp::Mul, &q(2, 1), &q(3, 1), &q(1, 1)));

    // Div: left / right = result.
    assert!(check_missing(ArithOp::Div, &q(6, 1), &q(3, 1), &q(2, 1)));
    assert!(!check_missing(ArithOp::Div, &q(1, 1), &q(3, 1), &q(2, 1)));
    assert!(!check_missing(ArithOp::Div, &q(6, 1), &q(1, 1), &q(2, 1)));
    assert!(!check_missing(ArithOp::Div, &q(6, 1), &q(3, 1), &q(1, 1)));

    // Unreduced fractions and negative values compare by value.
    assert!(check_missing(ArithOp::Add, &q(1, 2), &q(1, 3), &q(5, 6)));
    assert!(check_missing(ArithOp::Div, &q(6, 4), &q(3, 2), &q(1, 1)));
    assert!(check_missing(ArithOp::Sub, &-q(1, 2), &q(1, 2), &-q(1, 1)));
}

#[test]
fn check_missing_rejects_zero_divisor_and_zero_denominators() {
    // Division by zero on the right side.
    assert!(!check_missing(ArithOp::Div, &q(6, 1), &q(0, 1), &q(2, 1)));
    assert!(!check_missing(ArithOp::Div, &q(6, 1), &q(0, 5), &q(0, 1)));
    assert!(!check_missing(ArithOp::Div, &q(0, 1), &q(0, 1), &q(0, 1)));

    // Zero denominators in every position.
    assert!(!check_missing(ArithOp::Add, &q(1, 0), &q(2, 1), &q(3, 1)));
    assert!(!check_missing(ArithOp::Add, &q(1, 1), &q(2, 0), &q(3, 1)));
    assert!(!check_missing(ArithOp::Add, &q(1, 1), &q(2, 1), &q(3, 0)));
    assert!(!check_missing(ArithOp::Mul, &q(1, 0), &q(2, 1), &q(2, 1)));
    assert!(!check_missing(ArithOp::Div, &q(1, 0), &q(2, 1), &q(2, 1)));
}

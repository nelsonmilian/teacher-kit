use super::{
    check_affine_model, check_arith_seq, check_avg_rate, check_compound_interest, check_compound_op,
    check_function_table, check_geom_seq, check_interval_mem, check_simple_interest, SetOp,
};
use crate::school::fraction::Ratio;

fn r(negative: bool, top: Vec<u32>, bottom: Vec<u32>) -> Ratio {
    Ratio {
        negative,
        top,
        bottom,
    }
}

fn n(top: u32, bottom: u32) -> Ratio {
    r(false, vec![top], vec![bottom])
}

fn neg(top: u32, bottom: u32) -> Ratio {
    r(true, vec![top], vec![bottom])
}

fn zero() -> Ratio {
    n(0, 1)
}

fn bad_den() -> Ratio {
    n(1, 0)
}

#[test]
fn interval_membership_open_and_closed() {
    let lo = n(1, 2);
    let hi = n(3, 2);
    let mid = n(1, 1);

    // Closed interval [1/2, 3/2].
    assert_eq!(check_interval_mem(&lo, true, &hi, true, &lo), Ok(true));
    assert_eq!(check_interval_mem(&lo, true, &hi, true, &hi), Ok(true));
    assert_eq!(check_interval_mem(&lo, true, &hi, true, &mid), Ok(true));
    assert_eq!(check_interval_mem(&lo, true, &hi, true, &zero()), Ok(false));
    assert_eq!(check_interval_mem(&lo, true, &hi, true, &n(2, 1)), Ok(false));

    // Open interval (1/2, 3/2).
    assert_eq!(check_interval_mem(&lo, false, &hi, false, &lo), Ok(false));
    assert_eq!(check_interval_mem(&lo, false, &hi, false, &hi), Ok(false));
    assert_eq!(check_interval_mem(&lo, false, &hi, false, &mid), Ok(true));

    // Mixed endpoints.
    assert_eq!(check_interval_mem(&lo, false, &hi, true, &hi), Ok(true));
    assert_eq!(check_interval_mem(&lo, true, &hi, false, &lo), Ok(true));
    assert_eq!(check_interval_mem(&lo, false, &hi, true, &lo), Ok(false));
    assert_eq!(check_interval_mem(&lo, true, &hi, false, &hi), Ok(false));
}

#[test]
fn interval_membership_rejects_zero_denominators() {
    let one = n(1, 1);
    assert_eq!(check_interval_mem(&bad_den(), true, &one, true, &one), Err(()));
    assert_eq!(check_interval_mem(&zero(), true, &bad_den(), true, &one), Err(()));
    assert_eq!(check_interval_mem(&zero(), true, &one, true, &bad_den()), Err(()));
}

#[test]
fn compound_set_operations() {
    // Union is true for any member.
    assert!(check_compound_op(SetOp::Union, false, false, false));
    assert!(check_compound_op(SetOp::Union, true, false, true));
    assert!(check_compound_op(SetOp::Union, false, true, true));
    assert!(check_compound_op(SetOp::Union, true, true, true));
    assert!(!check_compound_op(SetOp::Union, false, false, true));

    // Intersection is true only when both belong.
    assert!(check_compound_op(SetOp::Intersect, true, true, true));
    assert!(check_compound_op(SetOp::Intersect, true, false, false));
    assert!(check_compound_op(SetOp::Intersect, false, true, false));
    assert!(check_compound_op(SetOp::Intersect, false, false, false));
    assert!(!check_compound_op(SetOp::Intersect, true, true, false));

    // Difference is true only when a belongs and b does not.
    assert!(check_compound_op(SetOp::Diff, true, false, true));
    assert!(check_compound_op(SetOp::Diff, true, true, false));
    assert!(check_compound_op(SetOp::Diff, false, false, false));
    assert!(check_compound_op(SetOp::Diff, false, true, false));
    assert!(!check_compound_op(SetOp::Diff, true, false, false));
    assert!(!check_compound_op(SetOp::Diff, true, true, true));
}

#[test]
fn arithmetic_sequence_term_and_sum() {
    // a0 = 1, d = 2, n = 2: terms 1, 3, 5; term = 5, sum = 9.
    assert!(check_arith_seq(&n(1, 1), &n(2, 1), 2, &n(5, 1), &n(9, 1)));
    // Unreduced forms are accepted.
    assert!(check_arith_seq(&n(2, 2), &n(4, 2), 2, &n(10, 2), &n(18, 2)));
    // n = 0: term = a0, sum = a0.
    assert!(check_arith_seq(&n(7, 1), &n(3, 1), 0, &n(7, 1), &n(7, 1)));
    // Negative common difference: a0 = 5, d = -2, n = 2 -> 5, 3, 1; sum = 9.
    assert!(check_arith_seq(&n(5, 1), &neg(2, 1), 2, &n(1, 1), &n(9, 1)));
    // Wrong term.
    assert!(!check_arith_seq(&n(1, 1), &n(2, 1), 2, &n(6, 1), &n(9, 1)));
    // Wrong sum.
    assert!(!check_arith_seq(&n(1, 1), &n(2, 1), 2, &n(5, 1), &n(8, 1)));
    // Zero denominators are rejected.
    assert!(!check_arith_seq(&bad_den(), &n(2, 1), 2, &n(5, 1), &n(9, 1)));
    assert!(!check_arith_seq(&n(1, 1), &n(2, 1), 2, &n(5, 1), &bad_den()));
}

#[test]
fn geometric_sequence_term_and_sum() {
    // a0 = 1, r = 2, n = 3: term = 8, sum = 15.
    assert!(check_geom_seq(&n(1, 1), &n(2, 1), 3, &n(8, 1), &n(15, 1)));
    // n = 0: term = a0, sum = a0 even for r != 1.
    assert!(check_geom_seq(&n(3, 1), &n(2, 1), 0, &n(3, 1), &n(3, 1)));
    // r = 1: a0 = 3, n = 2 -> term = 3, sum = 9.
    assert!(check_geom_seq(&n(3, 1), &n(1, 1), 2, &n(3, 1), &n(9, 1)));
    // r = 1 with n = 0: sum = a0.
    assert!(check_geom_seq(&n(5, 1), &n(1, 1), 0, &n(5, 1), &n(5, 1)));
    // Negative ratio: a0 = 1, r = -1, n = 3 -> term = -1, sum = 1 - 1 + 1 - 1 = 0.
    assert!(check_geom_seq(&n(1, 1), &neg(1, 1), 3, &neg(1, 1), &zero()));
    // Wrong term.
    assert!(!check_geom_seq(&n(1, 1), &n(2, 1), 3, &n(9, 1), &n(15, 1)));
    // Wrong sum (r != 1).
    assert!(!check_geom_seq(&n(1, 1), &n(2, 1), 3, &n(8, 1), &n(14, 1)));
    // Wrong sum (r = 1).
    assert!(!check_geom_seq(&n(3, 1), &n(1, 1), 2, &n(3, 1), &n(8, 1)));
    // Zero denominators are rejected.
    assert!(!check_geom_seq(&n(1, 1), &bad_den(), 2, &n(4, 1), &n(7, 1)));
}

#[test]
fn simple_interest_certificate() {
    // principal = 1000, rate = 1/20, time = 2 -> interest = 100, amount = 1100.
    assert!(check_simple_interest(
        &n(1000, 1),
        &n(1, 20),
        &n(2, 1),
        &n(100, 1),
        &n(1100, 1)
    ));
    // Zero principal is allowed.
    assert!(check_simple_interest(
        &zero(),
        &n(1, 20),
        &n(2, 1),
        &zero(),
        &zero()
    ));
    // Wrong interest.
    assert!(!check_simple_interest(
        &n(1000, 1),
        &n(1, 20),
        &n(2, 1),
        &n(101, 1),
        &n(1100, 1)
    ));
    // Wrong amount.
    assert!(!check_simple_interest(
        &n(1000, 1),
        &n(1, 20),
        &n(2, 1),
        &n(100, 1),
        &n(1099, 1)
    ));
    // Negative principal, rate, or time is rejected.
    assert!(!check_simple_interest(
        &neg(1000, 1),
        &n(1, 20),
        &n(2, 1),
        &neg(100, 1),
        &n(900, 1)
    ));
    assert!(!check_simple_interest(
        &n(1000, 1),
        &neg(1, 20),
        &n(2, 1),
        &neg(100, 1),
        &n(900, 1)
    ));
    assert!(!check_simple_interest(
        &n(1000, 1),
        &n(1, 20),
        &neg(2, 1),
        &neg(100, 1),
        &n(900, 1)
    ));
    // Zero denominator is rejected.
    assert!(!check_simple_interest(
        &bad_den(),
        &n(1, 20),
        &n(2, 1),
        &n(100, 1),
        &n(1100, 1)
    ));
}

#[test]
fn compound_interest_certificate() {
    // principal = 1000, factor = 3/2, periods = 2 -> amount = 1000 * 9/4 = 2250.
    assert!(check_compound_interest(
        &n(1000, 1),
        &n(3, 2),
        2,
        &n(2250, 1)
    ));
    // periods = 0: amount = principal.
    assert!(check_compound_interest(&n(500, 1), &n(3, 2), 0, &n(500, 1)));
    // factor = 1 is positive and allowed.
    assert!(check_compound_interest(&n(500, 1), &n(1, 1), 3, &n(500, 1)));
    // Zero principal is allowed.
    assert!(check_compound_interest(&zero(), &n(3, 2), 2, &zero()));
    // Wrong amount.
    assert!(!check_compound_interest(
        &n(1000, 1),
        &n(3, 2),
        2,
        &n(2249, 1)
    ));
    // factor = 0 is rejected.
    assert!(!check_compound_interest(&n(1000, 1), &zero(), 2, &zero()));
    // Negative factor is rejected.
    assert!(!check_compound_interest(
        &n(1000, 1),
        &neg(3, 2),
        2,
        &n(2250, 1)
    ));
    // Negative principal is rejected.
    assert!(!check_compound_interest(
        &neg(1000, 1),
        &n(3, 2),
        2,
        &neg(2250, 1)
    ));
    // Zero denominator is rejected.
    assert!(!check_compound_interest(
        &n(1000, 1),
        &n(3, 2),
        2,
        &bad_den()
    ));
}

#[test]
fn function_table_single_valuedness() {
    // Distinct x values with corresponding y values.
    let xs = [n(1, 1), n(2, 1), n(3, 1)];
    let ys = [n(4, 1), n(5, 1), n(6, 1)];
    assert!(check_function_table(&xs, &ys));

    // Repeated x with the same y is a function.
    let xs_rep = [n(1, 1), n(2, 1), n(1, 1)];
    let ys_rep = [n(5, 1), n(7, 1), n(5, 1)];
    assert!(check_function_table(&xs_rep, &ys_rep));

    // Repeated x with different y is not a function.
    let xs_bad = [n(1, 1), n(2, 1), n(1, 1)];
    let ys_bad = [n(5, 1), n(7, 1), n(6, 1)];
    assert!(!check_function_table(&xs_bad, &ys_bad));

    // Unreduced equal x values are still equal.
    let xs_unred = [n(1, 2), n(2, 4)];
    let ys_diff = [n(1, 1), n(2, 1)];
    assert!(!check_function_table(&xs_unred, &ys_diff));
    let ys_same = [n(3, 1), n(3, 1)];
    assert!(check_function_table(&xs_unred, &ys_same));

    // Mismatched lengths.
    assert!(!check_function_table(&xs, &ys[..2]));

    // Empty tables.
    assert!(check_function_table(&[], &[]));

    // Zero denominators in either slice.
    let xs_zero_den = [n(1, 1), bad_den()];
    let ys_ok = [n(1, 1), n(2, 1)];
    assert!(!check_function_table(&xs_zero_den, &ys_ok));
    let xs_ok = [n(1, 1), n(2, 1)];
    let ys_zero_den = [n(1, 1), bad_den()];
    assert!(!check_function_table(&xs_ok, &ys_zero_den));
}

#[test]
fn average_rate_of_change() {
    // (1, 2) to (3, 8): rate = (8 - 2) / (3 - 1) = 3.
    assert!(check_avg_rate(&n(1, 1), &n(2, 1), &n(3, 1), &n(8, 1), &n(3, 1)));
    // Unreduced fraction rate: 6/2.
    assert!(check_avg_rate(&n(1, 1), &n(2, 1), &n(3, 1), &n(8, 1), &n(6, 2)));
    // Negative rate: (1, 5) to (3, 1) -> (1 - 5) / (3 - 1) = -2.
    assert!(check_avg_rate(&n(1, 1), &n(5, 1), &n(3, 1), &n(1, 1), &neg(2, 1)));
    // Wrong rate.
    assert!(!check_avg_rate(&n(1, 1), &n(2, 1), &n(3, 1), &n(8, 1), &n(2, 1)));
    // x1 == x2 is rejected even for a zero rate.
    assert!(!check_avg_rate(&n(1, 1), &n(2, 1), &n(1, 1), &n(2, 1), &zero()));
    // Zero denominator is rejected.
    assert!(!check_avg_rate(&bad_den(), &n(2, 1), &n(3, 1), &n(8, 1), &n(3, 1)));
}

#[test]
fn affine_model_certificate() {
    // total = 2 * 3 + 1 = 7.
    assert!(check_affine_model(&n(2, 1), &n(3, 1), &n(1, 1), &n(7, 1)));
    // Negative base: total = 3 * 2 - 4 = 2.
    assert!(check_affine_model(&n(3, 1), &n(2, 1), &neg(4, 1), &n(2, 1)));
    // Zero base and zero rate.
    assert!(check_affine_model(&zero(), &n(5, 1), &zero(), &zero()));
    // Wrong total.
    assert!(!check_affine_model(&n(2, 1), &n(3, 1), &n(1, 1), &n(8, 1)));
    // Zero denominator is rejected.
    assert!(!check_affine_model(&n(2, 1), &n(3, 1), &bad_den(), &n(7, 1)));
}

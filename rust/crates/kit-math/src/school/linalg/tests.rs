use super::{
    check_dot_eq, check_mat2_det, check_mat2_inv, check_system_2x2, check_vec2_cross,
    check_vec2_dot, check_vec2_op, check_vec2_scale, Vec2Op,
};
use crate::school::fraction::{from_u128_pair, Ratio};

fn r(n: u128, d: u128) -> Ratio {
    from_u128_pair(n, d)
}

fn neg(a: Ratio) -> Ratio {
    -a
}

fn invalid() -> Ratio {
    Ratio { negative: false, top: vec![1], bottom: vec![0] }
}

#[test]
fn vec2_op_adds_and_subtracts_with_domain_and_value_checks() {
    assert!(check_vec2_op(
        Vec2Op::Add,
        &r(1, 2),
        &r(1, 3),
        &r(1, 4),
        &r(1, 6),
        &r(3, 4),
        &r(1, 2)
    ));
    assert!(check_vec2_op(
        Vec2Op::Sub,
        &r(1, 2),
        &r(1, 3),
        &r(1, 4),
        &r(1, 6),
        &r(1, 4),
        &r(1, 6)
    ));
    assert!(!check_vec2_op(
        Vec2Op::Add,
        &r(1, 2),
        &r(1, 3),
        &r(1, 4),
        &r(1, 6),
        &r(1, 2),
        &r(1, 2)
    ));
    assert!(!check_vec2_op(
        Vec2Op::Sub,
        &r(1, 2),
        &r(1, 3),
        &r(1, 4),
        &r(1, 6),
        &r(1, 4),
        &r(1, 3)
    ));
    assert!(!check_vec2_op(
        Vec2Op::Add,
        &r(1, 2),
        &invalid(),
        &r(1, 4),
        &r(1, 6),
        &r(3, 4),
        &r(1, 2)
    ));
}

#[test]
fn vec2_scale_checks_factor_and_rejects_denominator_zero() {
    assert!(check_vec2_scale(&r(2, 1), &r(1, 2), &r(3, 4), &r(1, 1), &r(3, 2)));
    assert!(check_vec2_scale(&neg(r(1, 2)), &r(2, 1), &r(4, 1), &neg(r(1, 1)), &neg(r(2, 1))));
    assert!(!check_vec2_scale(&r(2, 1), &r(1, 2), &r(3, 4), &r(1, 1), &r(1, 2)));
    assert!(!check_vec2_scale(&invalid(), &r(1, 2), &r(3, 4), &r(1, 1), &r(3, 2)));
    assert!(!check_vec2_scale(&r(2, 1), &r(1, 2), &r(3, 4), &invalid(), &r(3, 2)));
}

#[test]
fn vec2_dot_and_cross_check_values_and_domains() {
    assert!(check_vec2_dot(&r(1, 2), &r(1, 3), &r(2, 1), &r(3, 1), &r(2, 1)));
    assert!(!check_vec2_dot(&r(1, 2), &r(1, 3), &r(2, 1), &r(3, 1), &r(3, 1)));
    assert!(!check_vec2_dot(&r(1, 2), &invalid(), &r(2, 1), &r(3, 1), &r(2, 1)));
    assert!(!check_vec2_dot(&r(1, 2), &r(1, 3), &r(2, 1), &r(3, 1), &invalid()));

    assert!(check_vec2_cross(&r(1, 1), &r(0, 1), &r(0, 1), &r(1, 1), &r(1, 1)));
    assert!(check_vec2_cross(&r(1, 1), &r(2, 1), &r(3, 1), &r(4, 1), &neg(r(2, 1))));
    assert!(!check_vec2_cross(&r(1, 1), &r(2, 1), &r(3, 1), &r(4, 1), &r(2, 1)));
    assert!(!check_vec2_cross(&r(1, 1), &r(2, 1), &invalid(), &r(4, 1), &neg(r(2, 1))));
    assert!(!check_vec2_cross(&r(1, 1), &r(2, 1), &r(3, 1), &r(4, 1), &invalid()));
}

#[test]
fn mat2_det_checks_two_by_two_determinant() {
    assert!(check_mat2_det(&r(1, 1), &r(2, 1), &r(3, 1), &r(4, 1), &neg(r(2, 1))));
    assert!(check_mat2_det(&r(2, 1), &r(1, 1), &r(1, 1), &r(1, 1), &r(1, 1)));
    assert!(check_mat2_det(&r(1, 1), &r(2, 1), &r(2, 1), &r(4, 1), &r(0, 1)));
    assert!(!check_mat2_det(&r(1, 1), &r(2, 1), &r(3, 1), &r(4, 1), &r(2, 1)));
    assert!(!check_mat2_det(&invalid(), &r(2, 1), &r(3, 1), &r(4, 1), &neg(r(2, 1))));
    assert!(!check_mat2_det(&r(1, 1), &r(2, 1), &r(3, 1), &r(4, 1), &invalid()));
}

#[test]
fn mat2_inv_checks_identity_product_and_rejects_non_inverses() {
    // [[2, 1], [1, 1]]^{-1} = [[1, -1], [-1, 2]]
    assert!(check_mat2_inv(
        &r(2, 1),
        &r(1, 1),
        &r(1, 1),
        &r(1, 1),
        &r(1, 1),
        &neg(r(1, 1)),
        &neg(r(1, 1)),
        &r(2, 1)
    ));
    // Non-inverse: diagonal entries off by one.
    assert!(!check_mat2_inv(
        &r(2, 1),
        &r(1, 1),
        &r(1, 1),
        &r(1, 1),
        &r(1, 1),
        &neg(r(1, 1)),
        &neg(r(1, 1)),
        &r(1, 1)
    ));
    // Non-inverse: wrong off-diagonal sign.
    assert!(!check_mat2_inv(
        &r(2, 1),
        &r(1, 1),
        &r(1, 1),
        &r(1, 1),
        &r(1, 1),
        &r(1, 1),
        &neg(r(1, 1)),
        &r(2, 1)
    ));
    // Singular matrix [[1, 2], [2, 4]] with a bogus candidate inverse.
    assert!(!check_mat2_inv(
        &r(1, 1),
        &r(2, 1),
        &r(2, 1),
        &r(4, 1),
        &r(3, 1),
        &r(0, 1),
        &r(0, 1),
        &r(3, 1)
    ));
    // Zero denominator in one inverse entry.
    assert!(!check_mat2_inv(
        &r(2, 1),
        &r(1, 1),
        &r(1, 1),
        &r(1, 1),
        &invalid(),
        &neg(r(1, 1)),
        &neg(r(1, 1)),
        &r(2, 1)
    ));
}

#[test]
fn dot_eq_checks_match_and_rejects_length_mismatch_and_bad_entries() {
    assert!(check_dot_eq(&[], &[], &r(0, 1)));
    assert!(check_dot_eq(
        &[r(1, 1), r(2, 1), r(3, 1)],
        &[r(4, 1), r(5, 1), r(6, 1)],
        &r(32, 1)
    ));
    assert!(check_dot_eq(
        &[r(1, 2), r(1, 3)],
        &[r(2, 1), r(3, 1)],
        &r(2, 1)
    ));
    assert!(!check_dot_eq(&[r(1, 1)], &[], &r(0, 1)));
    assert!(!check_dot_eq(&[], &[r(1, 1)], &r(0, 1)));
    assert!(!check_dot_eq(&[r(1, 1)], &[r(1, 1), r(2, 1)], &r(1, 1)));
    assert!(!check_dot_eq(&[r(1, 1), r(2, 1)], &[r(3, 1), r(4, 1)], &r(10, 1)));
    assert!(!check_dot_eq(&[r(1, 1), invalid()], &[r(3, 1), r(4, 1)], &r(3, 1)));
    assert!(!check_dot_eq(&[r(1, 1)], &[invalid()], &r(1, 1)));
    assert!(!check_dot_eq(&[r(1, 1)], &[r(1, 1)], &invalid()));
    assert!(!check_dot_eq(&[r(1, 1)], &[r(1, 1)], &r(2, 1)));
}

#[test]
fn system_2x2_checks_solution_and_rejects_singular_and_incorrect_certificates() {
    // 2x + 3y = 8, x - y = -1 has solution (1, 2).
    assert!(check_system_2x2(
        &r(2, 1),
        &r(3, 1),
        &r(8, 1),
        &r(1, 1),
        &neg(r(1, 1)),
        &neg(r(1, 1)),
        &r(1, 1),
        &r(2, 1)
    ));
    // Correct equations, wrong solution point.
    assert!(!check_system_2x2(
        &r(2, 1),
        &r(3, 1),
        &r(8, 1),
        &r(1, 1),
        &neg(r(1, 1)),
        &neg(r(1, 1)),
        &r(2, 1),
        &r(1, 1)
    ));
    // Singular system: 2x + 4y = 6, x + 2y = 3; det = 2*2 - 4*1 = 0.
    assert!(!check_system_2x2(
        &r(2, 1),
        &r(4, 1),
        &r(6, 1),
        &r(1, 1),
        &r(2, 1),
        &r(3, 1),
        &r(1, 1),
        &r(1, 1)
    ));
    // Zero denominator in one system entry.
    assert!(!check_system_2x2(
        &r(2, 1),
        &r(3, 1),
        &invalid(),
        &r(1, 1),
        &neg(r(1, 1)),
        &neg(r(1, 1)),
        &r(1, 1),
        &r(2, 1)
    ));
}

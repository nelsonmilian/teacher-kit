use super::{check_abs, check_equiv, check_order, check_ordering, CmpOp};
use crate::school::fraction::Ratio;
use core::cmp::Ordering;

fn r(negative: bool, top: Vec<u32>, bottom: Vec<u32>) -> Ratio {
    Ratio { negative, top, bottom }
}

fn half() -> Ratio {
    r(false, vec![1], vec![2])
}

fn third() -> Ratio {
    r(false, vec![1], vec![3])
}

fn zero() -> Ratio {
    r(false, vec![0], vec![1])
}

#[test]
fn ordering_positive_negative_and_zero() {
    // 1/2 > 1/3
    assert!(check_ordering(&half(), &third(), Ordering::Greater));
    assert!(!check_ordering(&half(), &third(), Ordering::Less));
    assert!(!check_ordering(&half(), &third(), Ordering::Equal));
    // 1/3 < 1/2
    assert!(check_ordering(&third(), &half(), Ordering::Less));
    // equal values
    assert!(check_ordering(&half(), &half(), Ordering::Equal));
    assert!(!check_ordering(&half(), &half(), Ordering::Less));
    assert!(!check_ordering(&half(), &half(), Ordering::Greater));
    // negatives
    assert!(check_ordering(&r(true, vec![1], vec![2]), &zero(), Ordering::Less));
    assert!(check_ordering(&zero(), &r(true, vec![1], vec![2]), Ordering::Greater));
    assert!(check_ordering(&r(true, vec![1], vec![2]), &r(true, vec![1], vec![2]), Ordering::Equal));
}

#[test]
fn ordering_unreduced_fractions() {
    // 2/4 == 3/6
    assert!(check_ordering(&r(false, vec![2], vec![4]), &r(false, vec![3], vec![6]), Ordering::Equal));
    // -2/4 < 1/3
    assert!(check_ordering(&r(true, vec![2], vec![4]), &third(), Ordering::Less));
    // -3/4 < -1/2
    assert!(check_ordering(&r(true, vec![3], vec![4]), &r(true, vec![1], vec![2]), Ordering::Less));
    assert!(!check_ordering(&r(true, vec![3], vec![4]), &r(true, vec![1], vec![2]), Ordering::Greater));
}

#[test]
fn ordering_signed_zero() {
    let neg_zero = r(true, vec![0], vec![5]);
    let pos_zero = r(false, vec![0], vec![7]);
    assert!(check_ordering(&neg_zero, &pos_zero, Ordering::Equal));
    assert!(check_ordering(&neg_zero, &half(), Ordering::Less));
    assert!(check_ordering(&half(), &neg_zero, Ordering::Greater));
}

#[test]
fn ordering_rejects_zero_denominators() {
    assert!(!check_ordering(&r(false, vec![1], vec![]), &half(), Ordering::Equal));
    assert!(!check_ordering(&r(false, vec![1], vec![0]), &half(), Ordering::Equal));
    assert!(!check_ordering(&half(), &r(false, vec![1], vec![]), Ordering::Equal));
    assert!(!check_ordering(&half(), &r(false, vec![1], vec![0]), Ordering::Equal));
    // Even matching comparisons must be rejected.
    assert!(!check_ordering(&r(false, vec![1], vec![0]), &r(false, vec![1], vec![0]), Ordering::Equal));
}

#[test]
fn order_eq_and_ne() {
    assert!(check_order(&r(false, vec![2], vec![4]), &r(false, vec![3], vec![6]), CmpOp::Eq));
    assert!(!check_order(&half(), &third(), CmpOp::Eq));
    assert!(!check_order(&r(true, vec![0], vec![5]), &zero(), CmpOp::Ne));
    assert!(!check_order(&half(), &half(), CmpOp::Ne));
    assert!(check_order(&half(), &third(), CmpOp::Ne));
    assert!(check_order(&third(), &half(), CmpOp::Ne));
}

#[test]
fn order_lt_and_le() {
    assert!(check_order(&third(), &half(), CmpOp::Lt));
    assert!(!check_order(&half(), &third(), CmpOp::Lt));
    assert!(!check_order(&half(), &half(), CmpOp::Lt));
    assert!(check_order(&r(true, vec![2], vec![4]), &third(), CmpOp::Lt));
    assert!(check_order(&r(true, vec![3], vec![4]), &r(true, vec![1], vec![2]), CmpOp::Lt));

    assert!(check_order(&third(), &half(), CmpOp::Le));
    assert!(check_order(&half(), &half(), CmpOp::Le));
    assert!(check_order(&r(false, vec![2], vec![4]), &r(false, vec![3], vec![6]), CmpOp::Le));
    assert!(!check_order(&half(), &third(), CmpOp::Le));
}

#[test]
fn order_gt_and_ge() {
    assert!(check_order(&half(), &third(), CmpOp::Gt));
    assert!(!check_order(&third(), &half(), CmpOp::Gt));
    assert!(!check_order(&half(), &half(), CmpOp::Gt));

    assert!(check_order(&half(), &third(), CmpOp::Ge));
    assert!(check_order(&half(), &half(), CmpOp::Ge));
    assert!(!check_order(&third(), &half(), CmpOp::Ge));
    assert!(!check_order(&r(true, vec![2], vec![4]), &third(), CmpOp::Ge));
}

#[test]
fn order_signed_zero_and_negatives() {
    let neg_zero = r(true, vec![0], vec![5]);
    assert!(check_order(&neg_zero, &zero(), CmpOp::Eq));
    assert!(check_order(&neg_zero, &zero(), CmpOp::Le));
    assert!(check_order(&neg_zero, &zero(), CmpOp::Ge));
    assert!(!check_order(&neg_zero, &zero(), CmpOp::Lt));
    assert!(!check_order(&neg_zero, &zero(), CmpOp::Gt));
    assert!(check_order(&neg_zero, &half(), CmpOp::Lt));
    assert!(check_order(&neg_zero, &half(), CmpOp::Le));
    assert!(check_order(&half(), &neg_zero, CmpOp::Gt));
    assert!(check_order(&half(), &neg_zero, CmpOp::Ge));
}

#[test]
fn order_rejects_zero_denominators_for_every_op() {
    let ops = [CmpOp::Eq, CmpOp::Ne, CmpOp::Lt, CmpOp::Le, CmpOp::Gt, CmpOp::Ge];
    let bad_a = r(false, vec![1], vec![]);
    let bad_a_zero = r(false, vec![1], vec![0]);
    let bad_b = r(false, vec![1], vec![]);
    let bad_b_zero = r(false, vec![1], vec![0]);
    let mut i = 0;
    while i < ops.len() {
        let op = ops[i];
        assert!(!check_order(&bad_a, &half(), op));
        assert!(!check_order(&bad_a_zero, &half(), op));
        assert!(!check_order(&half(), &bad_b, op));
        assert!(!check_order(&half(), &bad_b_zero, op));
        assert!(!check_order(&bad_a_zero, &bad_b_zero, op));
        i += 1;
    }
}

#[test]
fn equivalence_unreduced_and_signed() {
    assert!(check_equiv(&r(false, vec![2], vec![4]), &r(false, vec![3], vec![6])));
    assert!(check_equiv(&r(false, vec![0], vec![5]), &r(true, vec![0], vec![7])));
    assert!(check_equiv(&half(), &half()));
    assert!(!check_equiv(&half(), &third()));
    assert!(!check_equiv(&r(true, vec![1], vec![2]), &half()));
    assert!(!check_equiv(&third(), &r(true, vec![1], vec![3])));
}

#[test]
fn equivalence_rejects_zero_denominators() {
    assert!(!check_equiv(&r(false, vec![1], vec![]), &half()));
    assert!(!check_equiv(&r(false, vec![1], vec![0]), &half()));
    assert!(!check_equiv(&half(), &r(false, vec![1], vec![])));
    assert!(!check_equiv(&half(), &r(false, vec![1], vec![0])));
    assert!(!check_equiv(&r(false, vec![0], vec![0]), &r(false, vec![0], vec![0])));
}

#[test]
fn absolute_value_cases() {
    let three_quarters = r(false, vec![3], vec![4]);
    let neg_three_quarters = r(true, vec![3], vec![4]);
    // negative -> positive magnitude
    assert!(check_abs(&neg_three_quarters, &three_quarters));
    // positive stays positive
    assert!(check_abs(&three_quarters, &three_quarters));
    // unreduced magnitude accepted
    assert!(check_abs(&neg_three_quarters, &r(false, vec![9], vec![12])));
    // zero and signed zero
    assert!(check_abs(&zero(), &zero()));
    assert!(check_abs(&r(true, vec![0], vec![5]), &zero()));
    assert!(check_abs(&zero(), &r(true, vec![0], vec![7])));
    // wrong sign
    assert!(!check_abs(&neg_three_quarters, &neg_three_quarters));
    assert!(!check_abs(&three_quarters, &neg_three_quarters));
    // wrong magnitude
    assert!(!check_abs(&neg_three_quarters, &r(false, vec![2], vec![4])));
    assert!(!check_abs(&neg_three_quarters, &r(false, vec![1], vec![2])));
}

#[test]
fn absolute_value_rejects_zero_denominators() {
    let half_val = half();
    assert!(!check_abs(&r(true, vec![1], vec![]), &half_val));
    assert!(!check_abs(&r(true, vec![1], vec![0]), &half_val));
    assert!(!check_abs(&r(true, vec![0], vec![0]), &half_val));
    assert!(!check_abs(&r(true, vec![1], vec![2]), &r(false, vec![1], vec![])));
    assert!(!check_abs(&r(true, vec![1], vec![2]), &r(false, vec![1], vec![0])));
}
